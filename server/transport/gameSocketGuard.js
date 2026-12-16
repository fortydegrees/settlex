// Validates every game-socket packet before boardgame.io sees it, and removes
// the stored initial state from what boardgame.io sends back.
//
// A packet that fails validation is dropped: boardgame.io never runs for it and
// the sender gets no reply.

import { isMatchId } from "../../lib/shared/matchIdentifiers.js";
import { moderateChat } from "../../lib/shared/chatModeration.js";
import { isReactionPayload } from "../../lib/shared/avatarReactions.js";
const SEAT_ID_PATTERN = /^\d{1,2}$/;
const MAX_CREDENTIALS_LENGTH = 256;
const MAX_NAME_LENGTH = 64;
const MAX_ARG_NODES = 256;
const MAX_ARG_DEPTH = 6;
const MAX_ARG_STRING_LENGTH = 256;
const MAX_LOGGED_DROPS_PER_SOCKET = 5;

// Keep property lookup and string conversion predictable for move arguments.
const UNSAFE_KEYS = new Set([
  "__proto__",
  "constructor",
  "prototype",
  "toString",
  "valueOf",
  "toJSON"
]);

const ACTION_KEYS = new Set(["type", "payload"]);
const MOVE_PAYLOAD_KEYS = new Set(["type", "args", "playerID", "credentials"]);
const CHAT_MESSAGE_KEYS = new Set(["id", "sender", "payload"]);

export const DEFAULT_CHAT_LIMITS = Object.freeze({
  maxTextLength: 500,
  maxMessages: 10,
  windowMs: 10_000
});

const isPlainObject = (value) =>
  value !== null &&
  typeof value === "object" &&
  Object.getPrototypeOf(value) === Object.prototype;

const hasOnlyKeys = (value, allowed) =>
  Object.keys(value).every((key) => allowed.has(key));

const isSeatId = (value) =>
  typeof value === "string" && SEAT_ID_PATTERN.test(value);

const isOptionalCredentials = (value) =>
  value == null ||
  (typeof value === "string" && value.length <= MAX_CREDENTIALS_LENGTH);

// True for bounded JSON data made only of plain values: no hostile keys, no
// binary attachments, no unbounded nesting or size.
const isSafeJson = (value, budget = { nodes: MAX_ARG_NODES }, depth = 0) => {
  budget.nodes -= 1;
  if (budget.nodes < 0 || depth > MAX_ARG_DEPTH) return false;
  if (value === null || typeof value === "boolean") return true;
  if (typeof value === "number") return Number.isFinite(value);
  if (typeof value === "string") return value.length <= MAX_ARG_STRING_LENGTH;
  if (Array.isArray(value)) {
    return value.every((entry) => isSafeJson(entry, budget, depth + 1));
  }
  if (!isPlainObject(value)) return false;
  return Object.keys(value).every(
    (key) =>
      key.length <= MAX_NAME_LENGTH &&
      !UNSAFE_KEYS.has(key) &&
      isSafeJson(value[key], budget, depth + 1)
  );
};

const checkUpdate = ([action, stateID, matchID, playerID], { isClientMove }) => {
  if (!isMatchId(matchID, 64)) return "match id";
  if (!isSeatId(playerID)) return "player id";
  if (!Number.isInteger(stateID) || stateID < 0) return "state id";
  if (!isPlainObject(action) || !hasOnlyKeys(action, ACTION_KEYS)) return "action shape";
  if (action.type !== "MAKE_MOVE") return "action type";

  const { payload } = action;
  if (!isPlainObject(payload) || !hasOnlyKeys(payload, MOVE_PAYLOAD_KEYS)) return "payload shape";
  if (typeof payload.type !== "string" || payload.type.length > MAX_NAME_LENGTH) return "move name";
  if (!isClientMove(payload.type)) return "move not allowed";
  // The move must belong to the authenticated seat.
  if (payload.playerID !== playerID) return "seat mismatch";
  if (!isOptionalCredentials(payload.credentials)) return "credentials";
  if (!Array.isArray(payload.args) || !isSafeJson(payload.args)) return "move arguments";
  // The internal dispatcher owns timeout and table-talk annotations.
  if (payload.args.some((arg) => isPlainObject(arg) &&
    (Object.hasOwn(arg, "forced") || Object.hasOwn(arg, "settlehexTableTalk")))) return "move arguments";
  return null;
};

const checkSync = ([matchID, playerID, credentials]) => {
  if (!isMatchId(matchID, 64)) return "match id";
  // A spectator syncs with no seat.
  if (playerID != null && !isSeatId(playerID)) return "player id";
  if (!isOptionalCredentials(credentials)) return "credentials";
  return null;
};

const chatText = (payload) => {
  if (typeof payload === "string") return payload;
  if (
    isPlainObject(payload) &&
    Object.keys(payload).length === 1 &&
    typeof payload.message === "string"
  ) {
    return payload.message;
  }
  return null;
};

const checkChat = ([matchID, message, credentials], { chatLimits }) => {
  if (!isMatchId(matchID, 64)) return "match id";
  if (!isPlainObject(message) || !hasOnlyKeys(message, CHAT_MESSAGE_KEYS)) return "chat shape";
  if (!isSeatId(message.sender)) return "chat sender";
  if (
    message.id != null &&
    (typeof message.id !== "string" || message.id.length > MAX_NAME_LENGTH)
  ) {
    return "chat id";
  }
  if (!isOptionalCredentials(credentials)) return "credentials";
  if (isReactionPayload(message.payload)) return null;
  const text = chatText(message.payload);
  if (text === null || text.length > chatLimits.maxTextLength) return "chat text";
  return null;
};

const createChatRateLimit = ({ maxMessages, windowMs }, now) => {
  const sentAt = [];
  return () => {
    const current = now();
    while (sentAt.length > 0 && current - sentAt[0] >= windowMs) sentAt.shift();
    if (sentAt.length >= maxMessages) return false;
    sentAt.push(current);
    return true;
  };
};

const CHECKS = { update: checkUpdate, sync: checkSync, chat: checkChat };
// Where each event carries its match id: update(action, stateID, matchID, playerID),
// sync(matchID, playerID, credentials), chat(matchID, message, credentials).
const MATCH_ID_INDEX = { update: 2, sync: 0, chat: 0 };

// boardgame.io replies through socket.emit for both direct sends and
// broadcasts. The live client never reads `initialState` (only client.reset()
// would), and it is the one part of a sync reply that passes through no
// player view.
const stripInitialStateFromSync = (socket) => {
  const emit = socket.emit.bind(socket);
  socket.emit = (event, ...args) => {
    const info = args[1];
    if (event === "sync" && isPlainObject(info) && "initialState" in info) {
      const { initialState: _withheld, ...rest } = info;
      return emit(event, args[0], rest, ...args.slice(2));
    }
    return emit(event, ...args);
  };
};

export function createGameSocketGuard({
  isClientMove,
  matchExists,
  chatLimits = DEFAULT_CHAT_LIMITS,
  logger = console,
  now = Date.now
} = {}) {
  if (typeof isClientMove !== "function") {
    throw new Error("isClientMove is required");
  }
  if (typeof matchExists !== "function") {
    throw new Error("matchExists is required");
  }
  const options = { isClientMove, chatLimits };

  return (socket, next) => {
    const allowChat = createChatRateLimit(chatLimits, now);
    const allowReaction = createChatRateLimit({ maxMessages: 3, windowMs: 5000 }, now);
    let loggedDrops = 0;
    const drop = (event, reason) => {
      // Reasons are fixed strings; nothing a client sent is echoed into logs.
      if (loggedDrops >= MAX_LOGGED_DROPS_PER_SOCKET) return;
      loggedDrops += 1;
      logger.warn?.(`[game-socket] dropped ${event} packet: ${reason}`);
    };

    stripInitialStateFromSync(socket);

    socket.use(async (packet, pass) => {
      const [event, ...args] = packet;
      const check = Object.hasOwn(CHECKS, event) ? CHECKS[event] : null;
      if (!check) {
        drop("unknown", "event not accepted");
        return;
      }

      try {
        const problem = check(args, options);
        if (problem) {
          drop(event, problem);
          return;
        }
        // Sync and update apply only to existing matches.
        if (!(await matchExists(args[MATCH_ID_INDEX[event]]))) {
          drop(event, "unknown match");
          return;
        }
        if (event === "chat" && isReactionPayload(args[1].payload)) {
          if (!allowReaction()) {
            drop(event, "reaction rate limit");
            return;
          }
        } else if (event === "chat") {
          if (!allowChat()) {
            drop(event, "chat rate limit");
            return;
          }
          // boardgame.io broadcasts this packet and the archive reads the same payload.
          const message = args[1];
          const text = moderateChat(chatText(message.payload));
          if (text === null) {
            drop(event, "chat language");
            return;
          }
          message.payload = typeof message.payload === "string" ? text : { message: text };
        }
        // Never forward the client's numPlayers (the 4th sync argument).
        if (event === "sync") packet.length = 4;
      } catch {
        drop(event, "validation failed");
        return;
      }
      pass();
    });

    next();
  };
}

export function installGameSocketGuard({ io, gameName, ...options } = {}) {
  if (!io?.of) throw new Error("A socket.io server is required");
  if (typeof gameName !== "string" || !gameName) {
    throw new Error("gameName is required");
  }
  io.of(gameName).use(createGameSocketGuard(options));
}
