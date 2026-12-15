import {
  readLobbyRulePreferences,
  resolveLobbyPreset,
  lobbySettingsEqual,
  lobbySettingsKey,
  normalizeLobbySettings,
} from "./lobbySettings.js";

// Pure lobby rules shared by the lobby service and its tests. A lobby record is
//   { id, visibility, status, closedReason, hostAccountId, seatCount, settings,
//     gameMatchID, createdAt, startedAt, startingAt, startToken, seats: [...] }
// with seats in join order:
//   { accountId, name, emoji, joinedAt, seenAt, color, ready,
//     gamePlayerID, gameCredentials }
// Times are Date objects.

export const LOBBY_VISIBILITY = Object.freeze({ PRIVATE: "private", PUBLIC: "public" });
export const LOBBY_STATUS = Object.freeze({ OPEN: "open", STARTED: "started", CLOSED: "closed" });
export const LOBBY_CLOSED_REASON = Object.freeze({
  HOST_CLOSED: "host-closed",
  EMPTY: "empty",
});

// A seat shows as "away" after this long without its page checking in, and is
// given up after LOBBY_SEAT_TIMEOUT_MS (a closed tab, a phone left locked).
// Background tabs throttle timers to about once a minute, so both sit well
// above the page's polling interval.
export const LOBBY_SEAT_AWAY_MS = 45_000;
export const LOBBY_SEAT_TIMEOUT_MS = 5 * 60_000;
export const LOBBY_PAGE_RELOAD_GRACE_MS = 6000;
export const LOBBY_SEEN_WRITE_INTERVAL_MS = 15_000;
export const LOBBY_LIVE_LISTING_WINDOW_MS = 6 * 60 * 60_000;
// Start claims the lobby for this long while it creates the game, then lets go
// of the row lock. A start that dies part-way frees the lobby when it lapses.
export const LOBBY_START_LEASE_MS = 45_000;

export const LOBBY_HISTORY_LIMIT = 100;
// Once both the original row and its preceding history have scrolled off,
// an unsuccessful request and a lost acknowledgement are indistinguishable.
export const canRetryLobbyChat = (messages, retryAfter) =>
  messages.length < LOBBY_HISTORY_LIMIT || messages.some((entry) => entry.id === retryAfter);

export class LobbyError extends Error {
  constructor(message, { status = 400, code } = {}) {
    super(message);
    this.name = "LobbyError";
    this.status = status;
    this.code = code;
  }
}

export const lobbyErrors = {
  notFound: () => new LobbyError("This lobby doesn't exist.", { status: 404, code: "LOBBY_NOT_FOUND" }),
  closed: () => new LobbyError("This lobby has closed.", { status: 410, code: "LOBBY_CLOSED" }),
  started: () => new LobbyError("This game has already started.", { status: 409, code: "LOBBY_STARTED" }),
  full: () => new LobbyError("Every seat in this lobby is taken.", { status: 409, code: "LOBBY_FULL" }),
  chatDeliveryUnknown: () => new LobbyError("Delivery is unknown. This message is too old to retry.", { status: 409, code: "CHAT_DELIVERY_UNKNOWN" }),
  accountChanged: () => new LobbyError("Switch back to the account that was in this lobby.", { status: 409, code: "ACCOUNT_CHANGED" }),
  kicked: () => new LobbyError("You were kicked from this lobby.", { status: 403, code: "LOBBY_KICKED" }),
  notSeated: () => new LobbyError("You don't have a seat in this lobby.", { status: 403, code: "NOT_SEATED" }),
  notHost: () => new LobbyError("Only the host can do that.", { status: 403, code: "NOT_HOST" }),
  notFull: () => new LobbyError("Every seat must be filled to start.", { status: 409, code: "LOBBY_NOT_FULL" }),
  notReady: () => new LobbyError("Everyone must be ready to start.", { status: 409, code: "NOT_READY" }),
  rematchUnavailable: () => new LobbyError("The match hasn’t finished yet. Try again in a moment.", { status: 409, code: "MATCH_NOT_FINISHED" }),
  startFailed: () => new LobbyError("The game couldn't be started. Try again.", { status: 503, code: "START_FAILED" }),
  starting: () => new LobbyError("The game is starting.", { status: 409, code: "LOBBY_STARTING" }),
  settingsConflict: () => new LobbyError("The lobby settings changed while you were editing.", { status: 409, code: "LOBBY_SETTINGS_CONFLICT" }),
  seatChanged: () => new LobbyError("Your seat changed. Check your selection and try again.", { status: 409, code: "SEAT_CHANGED" }),
  settingsChanged: () => new LobbyError("The host changed the settings. Check them, then ready up again.", { status: 409, code: "SETTINGS_CHANGED" }),
  tooManyLobbies: (message) => new LobbyError(message, { status: 429, code: "TOO_MANY_LOBBIES" }),
  colorTaken: () => new LobbyError("That colour is too close to another player's.", { status: 409, code: "COLOR_TAKEN" }),
  invalid: (message) => new LobbyError(message, { status: 400, code: "INVALID_LOBBY_REQUEST" }),
};

const msSince = (date, now) => now.getTime() - new Date(date).getTime();

export const findSeat = (record, accountId) =>
  accountId ? record.seats.find((seat) => seat.accountId === accountId) ?? null : null;

export const isLobbyStarting = (record, now) =>
  record.status === LOBBY_STATUS.OPEN &&
  Boolean(record.startingAt) &&
  msSince(record.startingAt, now) < LOBBY_START_LEASE_MS;

export const isLobbyHost = (record, accountId) =>
  Boolean(accountId) && record.hostAccountId === accountId;

// A departed guest is immediately replaceable. Keep their visit briefly so
// a reload can reconnect if nobody else took the seat in the meantime.
// Reserve the host's place through reload grace so a new arrival cannot displace
// the host while another tab is reconnecting.
export const occupiedLobbySeats = (record) =>
  record.seats.filter((seat) => !seat.reconnectUntil || seat.accountId === record.hostAccountId);

// Drops seats that stopped checking in, passes the host role on when the host
// is gone, and closes a lobby nobody is left in. Started and closed lobbies are
// history and never change here.
// A lobby that is starting keeps its seats until the start lands or lapses.
export const sweepLobby = (record, { now }) => {
  if (record.status !== LOBBY_STATUS.OPEN || isLobbyStarting(record, now)) return record;
  const someonePresent = record.seats.some((seat) =>
    !seat.awaitingReturn && !seat.reconnectUntil && msSince(seat.seenAt, now) < LOBBY_SEAT_TIMEOUT_MS);
  const seats = record.seats.filter((seat) => {
    if (seat.awaitingReturn && someonePresent) return true;
    if (msSince(seat.seenAt, now) >= LOBBY_SEAT_TIMEOUT_MS) return false;
    return !seat.reconnectUntil || new Date(seat.reconnectUntil) > now;
  });
  return settleLobbyHost({ ...record, seats });
};

// After seats change: keep the host if still seated, otherwise hand the lobby
// to whoever has waited longest, or close it when it is empty.
export const settleLobbyHost = (record) => {
  if (record.status !== LOBBY_STATUS.OPEN) return record;
  if (record.seats.some((seat) => seat.accountId === record.hostAccountId)) return record;
  // A guest who has already left cannot inherit the room during reload grace.
  const candidates = occupiedLobbySeats(record);
  const [nextHost] = candidates.sort((left, right) => new Date(left.joinedAt) - new Date(right.joinedAt));
  if (!nextHost) return { ...record, seats: [], status: LOBBY_STATUS.CLOSED, closedReason: LOBBY_CLOSED_REASON.EMPTY };
  return {
    ...record,
    hostAccountId: nextHost.accountId,
    // The new host's Start is their ready; nobody is waiting on them.
    seats: record.seats.map((seat) =>
      seat.accountId === nextHost.accountId ? { ...seat, ready: false } : seat
    ),
  };
};

export const lobbyGuests = (record) =>
  record.seats.filter((seat) => seat.accountId !== record.hostAccountId);

export const canStartLobby = (record) =>
  record.status === LOBBY_STATUS.OPEN &&
  record.seats.length === record.seatCount &&
  record.seats.every((seat) => !seat.awaitingReturn && !seat.reconnectUntil) &&
  lobbyGuests(record).every((seat) => seat.ready);

// Activity saved before event tags used these server-authored phrases. Ordinary
// chat bypasses this path so player messages keep their exact text and styling.
const legacyActivityPatterns = [
  ["join", / joined the lobby\.$/], ["leave", / left the lobby\.$/], ["kick", / from their seat\.$/],
  ["ready", / is ready\.$/], ["unready", / is no longer ready\.$/], ["waiting", /^Waiting for /],
  ["public", / made the lobby public\.$/], ["private", / made the lobby private\.$/],
  ["colour", / changed colour to /], ["timer", / changed turn timer to /],
  ["victoryPoints", / changed points to win to /], ["discardLimit", / changed discard limit to /],
  ["board", / changed board to /], ["dice", / changed dice to /], ["firstPlayer", / changed first player to /],
  ["rules", / applied the .+ preset\.$/],
];

// Earlier rows stored only a sentence. Recover names in the actor and target
// positions, so a rule value or a player's own message never becomes a mention.
const legacyActivityParts = (text, event, colors) => {
  if (event === "colour") {
    const change = /^(.+) changed colour to ([\w-]+)\.$/.exec(text);
    if (change) colors.set(change[1], change[2]);
  }
  const player = (name) => ({ name, color: colors.get(name) ?? null });
  if (event === "waiting") {
    const waiting = /^Waiting for (.+) to be ready\.$/.exec(text);
    if (waiting) return ["Waiting for ", player(waiting[1]), " to be ready."];
  }
  if (event === "kick") {
    const kick = /^(.+?)( kicked | removed )(.+?)( from their seat\.|\.)$/.exec(text);
    if (kick) return [player(kick[1]), kick[2], player(kick[3]), kick[4]];
  }
  const actor = /^(.+?)( (?:joined|rejoined|left|is|made|changed|applied) .+)$/.exec(text);
  return actor ? [player(actor[1]), actor[2]] : [text];
};

const presentActivity = (entry, colors) => {
  const { id } = entry;
  const text = entry.event ? entry.text : entry.text.replace(/\. (?:Waiting for .+ to ready up again|Ready up again to confirm)\.$/, ".");
  const event = entry.event ?? legacyActivityPatterns.find(([, pattern]) => pattern.test(text))?.[0];
  const parts = entry.parts ?? legacyActivityParts(text, event, colors);
  return { id, kind: "activity", event, text, parts };
};

// What one viewer may see. Credentials never leave the server here; account
// IDs don't either, only whether a seat is the viewer's own.
export const presentLobby = (record, { viewerAccountId = null, now, chatKeyFor }) => {
  const kick = record.kicks?.[viewerAccountId];
  if (kick?.outside) return {
    id: record.id, status: "kicked",
    viewer: { seated: false, isHost: false, kickCount: kick.count, canRejoin: kick.count === 1 && record.status === LOBBY_STATUS.OPEN },
  };
  const settings = normalizeLobbySettings(record.settings);
  const rulePreferences = readLobbyRulePreferences(settings, record.rulePreferences);
  const { basePreset } = rulePreferences;
  const preset = lobbySettingsEqual(settings, resolveLobbyPreset(basePreset)) ? basePreset : "custom";
  const visit = findSeat(record, viewerAccountId);
  const viewerSeat = visit?.reconnectUntil ? null : visit;
  const viewerIsHost = Boolean(viewerSeat) && isLobbyHost(record, viewerAccountId);
  const seats = occupiedLobbySeats(record).map((seat) => ({
    ...(chatKeyFor ? { chatKey: chatKeyFor(seat.accountId) } : {}),
    ...(seat.seatKey && (viewerIsHost || seat.accountId === viewerAccountId) ? { seatKey: seat.seatKey } : {}),
    ...(viewerIsHost && record.kicks?.[seat.accountId]?.count ? { previouslyKicked: true } : {}),
    name: seat.name ?? "Player",
    emoji: seat.emoji ?? "",
    color: seat.color ?? null,
    isHost: seat.accountId === record.hostAccountId,
    isYou: seat.accountId === viewerAccountId,
    ...(seat.accountId === viewerAccountId ? { editVersion: seat.editVersion ?? 0 } : {}),
    ready: seat.accountId === record.hostAccountId ? null : Boolean(seat.ready),
    ...(seat.awaitingReturn ? { awaitingReturn: true } : {}),
    away: !seat.awaitingReturn && record.status === LOBBY_STATUS.OPEN && msSince(seat.seenAt, now) >= LOBBY_SEAT_AWAY_MS,
  }));
  const colors = new Map();
  // Seed older logs from the earliest known chat colour, then follow changes in order.
  for (const player of [...(record.messages ?? []), ...seats]) {
    if (player.name && player.color && !colors.has(player.name)) colors.set(player.name, player.color);
  }
  return {
    id: record.id,
    visibility: record.visibility,
    status: record.status,
    closedReason: record.closedReason ?? null,
    seatCount: record.seatCount,
    settings,
    preset,
    basePreset,
    ...(viewerIsHost ? { rulePreferences } : {}),
    seats,
    messages: (viewerSeat || record.status === LOBBY_STATUS.OPEN ? record.messages ?? [] : []).map((entry) => {
      const { id, text, kind, name, emoji, color, authorId } = entry;
      const spectator = viewerIsHost && record.kicks?.[authorId];
      const moderation = spectator?.spectatorKey ? { kickKey: spectator.spectatorKey, kickName: spectator.name } : {};
      if (kind === "activity") return { ...presentActivity(entry, colors), ...moderation };
      if (name && color) colors.set(name, color);
      const isYou = Boolean(viewerAccountId) && viewerAccountId === authorId;
      return { id, text, name, emoji, color, isYou,
        ...(chatKeyFor && authorId ? { chatKey: chatKeyFor(authorId) } : {}),
        ...(isYou && entry.requestId ? { requestId: entry.requestId } : {}), ...moderation };
    }),
    settingsKey: lobbySettingsKey(settings),
    starting: isLobbyStarting(record, now),
    canStart: canStartLobby(record) && !isLobbyStarting(record, now),
    gameMatchID: record.status === LOBBY_STATUS.STARTED ? record.gameMatchID ?? null : null,
    viewer: {
      seated: Boolean(viewerSeat),
      ...(visit?.reconnectUntil && visit.seatKey ? { reconnectSeatKey: visit.seatKey } : {}),
      isHost: viewerIsHost,
    },
  };
};

export const isLobbyId = (value) => typeof value === "string" && /^[A-Za-z0-9_-]{6,32}$/.test(value);
