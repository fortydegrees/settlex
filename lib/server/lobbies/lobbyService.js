import { createHash, randomBytes, randomUUID } from "node:crypto";
import { CHAT_BLOCKED, moderateChat } from "../../shared/chatModeration.js";
import {
  PLAYER_COLOR_OPTIONS,
  normalizePlayerColorId,
} from "../../../app/_features/theme/playerColors.js";
import { lobbyColorsConflict } from "../../shared/lobbyColors.js";
import {
  DEFAULT_LOBBY_PRESET_ID,
  LobbySettingsError,
  applyLobbySettingsPatch,
  changeLobbyRules,
  readLobbyRulePreferences,
  buildLobbyGameSetupData,
  lobbySettingsEqual,
  lobbySettingsKey,
  orderLobbySeatsForGame,
  resolveLobbyPreset,
} from "../../shared/lobbySettings.js";
import {
  LOBBY_CLOSED_REASON,
  LOBBY_LIVE_LISTING_WINDOW_MS,
  LOBBY_HISTORY_LIMIT,
  canRetryLobbyChat,
  LOBBY_SEAT_TIMEOUT_MS,
  LOBBY_SEEN_WRITE_INTERVAL_MS,
  LOBBY_START_LEASE_MS,
  LOBBY_STATUS,
  LOBBY_VISIBILITY,
  canStartLobby,
  findSeat,
  occupiedLobbySeats,
  LOBBY_PAGE_RELOAD_GRACE_MS,
  isLobbyHost,
  isLobbyStarting,
  lobbyErrors,
  presentLobby,
  settleLobbyHost,
  sweepLobby,
} from "../../shared/lobbyState.js";
import { getLobbyUrl, lobbyListing } from "../../shared/lobbyListing.js";
import { describeLobbyPreset, describeLobbySettings } from "../../shared/lobbyRuleLabels.js";
import { getLiveMatch } from "../matches/getLiveMatch.js";
import {
  GAME_NAME,
  assertOk,
  getGameServerBaseUrl,
  joinMatchForAccount,
} from "../matches/joinMatchForAccount.js";
import { pauseMatchAlertsForAccounts } from "../matchAlerts/matchAlertStore.js";
import { createLobbyStore, lobbyRecordChanged } from "./lobbyStore.js";

export const LOBBY_SEAT_COUNT = 2;
export const MAX_LOBBIES_PER_ACCOUNT_PER_HOUR = 20;
// The game server must answer within this, or the request is given up.
export const GAME_SERVER_TIMEOUT_MS = 8_000;
const LIVE_CHECK_CACHE_MS = 30_000;
const LIVE_LIST_CACHE_MS = 3_000;
const ABANDONED_SWEEP_INTERVAL_MS = 60_000;
const COLOR_IDS = PLAYER_COLOR_OPTIONS.map((option) => option.id);

export { getLobbyUrl };

const newLobbyId = () => randomBytes(9).toString("base64url");

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

const withSettingsErrors = (run) => {
  try {
    return run();
  } catch (error) {
    if (error instanceof LobbySettingsError) throw lobbyErrors.invalid(error.message);
    throw error;
  }
};

const readVisibility = (value) => {
  if (value === LOBBY_VISIBILITY.PRIVATE || value === LOBBY_VISIBILITY.PUBLIC) return value;
  throw lobbyErrors.invalid("Visibility must be private or public.");
};

// The account's own colour if nobody seated is wearing it (or something too
// close to it), otherwise the first colour that is free.
export const pickSeatColor = ({ preferred, takenColors }) => {
  const isFree = (color) => !takenColors.some((taken) => lobbyColorsConflict(taken, color));
  const wanted = normalizePlayerColorId(preferred);
  if (COLOR_IDS.includes(wanted) && isFree(wanted)) return wanted;
  return COLOR_IDS.find(isFree) ?? COLOR_IDS[0];
};

const appendEntry = (record, entry) => ({ ...record, messages: [...(record.messages ?? []).slice(1 - LOBBY_HISTORY_LIMIT), entry] });
// Keep the name and seat colour that everyone saw when the event happened.
const activityEntry = (event, ...pieces) => {
  const parts = pieces.map((piece) => typeof piece === "string" ? piece : { name: piece.name, color: piece.color ?? null });
  return { id: randomUUID(), kind: "activity", event, parts, text: parts.map((part) => part.name ?? part).join("") };
};
const activity = (record, event, ...pieces) => appendEntry(record, activityEntry(event, ...pieces));

const logDepartures = (before, after) => {
  let record = after;
  for (const seat of before.seats) {
    if (!findSeat(after, seat.accountId)) record = activity(record, "leave", seat, " left the lobby.");
  }
  return record;
};

// Only a lost visit produces a departure. Refreshing or closing a second tab stays quiet.
const sweepVisits = (record, time) => logDepartures(record, sweepLobby(record, time));

// Identifies this particular visit without sending account IDs to clients.
const seatKeyFor = (record, seat) => {
  const visit = [record.id, seat.accountId, new Date(seat.joinedAt).getTime()];
  if (record.gameMatchID) visit.push(record.gameMatchID);
  if (record.kicks?.[seat.accountId]?.count) visit.push(record.kicks[seat.accountId].count);
  return createHash("sha256").update(JSON.stringify(visit)).digest("base64url");
};

const seatForAccount = (account, now, takenColors) => ({
  accountId: account.id,
  name: account.currentUsername,
  emoji: account.avatarEmoji ?? "",
  joinedAt: now,
  seenAt: now,
  color: pickSeatColor({ preferred: account.avatarColor, takenColors }),
  ready: false,
  gamePlayerID: null,
  gameCredentials: null,
});

// Open, and not held by a start in progress.
const requireOpen = (record, now) => {
  if (record.status === LOBBY_STATUS.CLOSED) throw lobbyErrors.closed();
  if (record.status === LOBBY_STATUS.STARTED) throw lobbyErrors.started();
  if (isLobbyStarting(record, now)) throw lobbyErrors.starting();
};

const requireSeat = (record, account) => {
  const seat = findSeat(record, account?.id);
  if (!seat || seat.reconnectUntil) throw lobbyErrors.notSeated();
  return seat;
};

const requireHost = (record, account) => {
  requireSeat(record, account);
  if (!isLobbyHost(record, account.id)) throw lobbyErrors.notHost();
};

const replaceSeat = (record, accountId, change) => ({
  ...record,
  seats: record.seats.map((seat) => (seat.accountId === accountId ? { ...seat, ...change } : seat)),
});

// The seat's page checks in on every poll; the write is throttled.
const touchSeat = (record, accountId, now) => {
  const seat = findSeat(record, accountId);
  if (!seat || seat.reconnectUntil || record.status !== LOBBY_STATUS.OPEN) return record;
  if (seat.awaitingReturn) return replaceSeat(record, accountId, { seenAt: now, awaitingReturn: false });
  if (now - new Date(seat.seenAt) < LOBBY_SEEN_WRITE_INTERVAL_MS) return record;
  return replaceSeat(record, accountId, { seenAt: now });
};

// Every game-server request gets a deadline, so a slow game server can't hold
// a web request (or anything it holds) indefinitely.
const withTimeout = (fetchImpl, timeoutMs) => (url, init = {}) =>
  fetchImpl(url, { ...init, signal: init.signal ?? AbortSignal.timeout(timeoutMs) });

export const createGameServerLobbyGames = ({ fetchImpl: rawFetch = fetch, baseUrl, timeoutMs = GAME_SERVER_TIMEOUT_MS } = {}) => {
  const fetchImpl = withTimeout(rawFetch, timeoutMs);
  const readMatch = async (matchID) => {
    try {
      return await getLiveMatch({ matchID, fetchImpl, baseUrl });
    } catch (error) {
      if (error?.status === 404 || error?.status === 410) return null;
      throw error;
    }
  };
  return {
  // Always unlisted: matchmaking must never offer a lobby's seat to a stranger,
  // and the public Live list comes from the lobby table instead.
  async create({ numPlayers, setupData }) {
    const created = await fetchImpl(`${getGameServerBaseUrl(baseUrl)}/games/${GAME_NAME}/create`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ numPlayers, unlisted: true, setupData }),
    }).then(assertOk);
    if (!created?.matchID) throw new Error("Create succeeded but returned no matchID.");
    return created.matchID;
  },
  async join({ matchID, playerID, account }) {
    const joined = await joinMatchForAccount({ fetchImpl, baseUrl, matchID, playerID, account });
    if (!joined?.playerCredentials) throw new Error("Join succeeded but returned no credentials.");
    return joined.playerCredentials;
  },
  async isFinished(matchID) {
    return Boolean((await readMatch(matchID))?.gameover);
  },
  async isLive(matchID) {
    const match = await readMatch(matchID);
    return Boolean(match && !match.gameover);
  },
  };
};

const summarizeLobby = (record, now) => lobbyListing(presentLobby(record, { now }));

// Includes private and full rooms, as well as a seat still inside its reload grace.
// Directory reads must never renew that grace or keep an abandoned seat alive.
const accountRooms = async (queries, accountId, now) => (await queries.listAccountOpenLobbies(accountId))
  .map((record) => sweepLobby(record, { now }))
  .filter((record) => record.status === LOBBY_STATUS.OPEN && findSeat(record, accountId));

export const createLobbyService = ({
  store = createLobbyStore(),
  games = createGameServerLobbyGames(),
  pauseAlerts = pauseMatchAlertsForAccounts,
  random = Math.random,
  makeLobbyId = newLobbyId,
  makeStartToken = () => randomBytes(12).toString("base64url"),
  logger = console,
} = {}) => {
  const view = (record, account, now) => {
    // Link a visitor's chat to their seat even after a rename or rejoin. Keep
    // account IDs and the host's separate removal keys private.
    const chatKeys = new Map();
    const chatKeyFor = (id) => {
      if (!chatKeys.has(id)) {
        chatKeys.set(id, createHash("sha256").update(JSON.stringify(["chat", record.id, id])).digest("base64url"));
      }
      return chatKeys.get(id);
    };
    return presentLobby({
      ...record,
      seats: record.seats.map((seat) => ({ ...seat, seatKey: seatKeyFor(record, seat) })),
    }, { viewerAccountId: account?.id, now, chatKeyFor });
  };
  const liveChecks = new Map();
  let liveListCache = null;
  let lastAbandonedSweep = 0;

  // Whether a started game is still going, remembered briefly: the lobby list
  // is polled by everyone on /lobbies.
  const isLiveCached = async (matchID, now) => {
    const cached = liveChecks.get(matchID);
    if (cached && now.getTime() - cached.at < LIVE_CHECK_CACHE_MS) return cached.live;
    const live = await games.isLive(matchID);
    liveChecks.set(matchID, { live, at: now.getTime() });
    if (liveChecks.size > 500) liveChecks.delete(liveChecks.keys().next().value);
    return live;
  };

  // Seat availability must reflect a just-completed Leave. Only the live-game
  // section can reuse a directory result across requests.
  const listLive = async (now, limit) => {
    if (liveListCache?.limit === limit && now.getTime() - liveListCache.at < LIVE_LIST_CACHE_MS) {
      return liveListCache.live;
    }
    const records = await store.listStartedPublicLobbies({
      startedSince: new Date(now.getTime() - LOBBY_LIVE_LISTING_WINDOW_MS), limit,
    });
    const checks = await Promise.all(
      records.map(async (record) => {
        try {
          return (await isLiveCached(record.gameMatchID, now)) ? record : null;
        } catch (error) {
          logger.warn?.("Failed to check a started lobby's game", { lobbyId: record.id, error });
          return null;
        }
      })
    );
    const live = checks.filter(Boolean).map((room) => summarizeLobby(room, now));
    liveListCache = { at: now.getTime(), limit, live };
    return live;
  };

  const sweepAbandoned = async (now) => {
    if (now.getTime() - lastAbandonedSweep < ABANDONED_SWEEP_INTERVAL_MS) return;
    lastAbandonedSweep = now.getTime();
    try {
      await store.closeAbandonedLobbies({
        seenSince: new Date(now.getTime() - LOBBY_SEAT_TIMEOUT_MS),
        startLeaseSince: new Date(now.getTime() - LOBBY_START_LEASE_MS),
      });
    } catch (error) {
      logger.warn?.("Failed to close abandoned lobbies", { error });
    }
  };

  return {
    async create({ account, options = {}, now }) {
      if (!isObject(options)) throw lobbyErrors.invalid("Lobby options must be an object.");
      const visibility = readVisibility(options.visibility ?? LOBBY_VISIBILITY.PRIVATE);
      const { requestId } = options;
      if (requestId != null && (typeof requestId !== "string" || !/^[a-f0-9-]{36}$/i.test(requestId))) {
        throw lobbyErrors.invalid("Invalid lobby creation request ID.");
      }
      // Scope each retry key to its creator, including after the lobby changes hosts.
      const id = requestId
        ? createHash("sha256").update(JSON.stringify([account.id, requestId])).digest("base64url").slice(0, 22)
        : makeLobbyId();
      const settings = withSettingsErrors(() =>
        options.settings == null
          ? resolveLobbyPreset(options.preset ?? DEFAULT_LOBBY_PRESET_ID)
          : applyLobbySettingsPatch(resolveLobbyPreset(options.preset ?? DEFAULT_LOBBY_PRESET_ID), options.settings)
      );
      const record = {
        id,
        visibility,
        status: LOBBY_STATUS.OPEN,
        closedReason: null,
        hostAccountId: account.id,
        seatCount: LOBBY_SEAT_COUNT,
        settings,
        rulePreferences: readLobbyRulePreferences(settings, { basePreset: options.settings?.preset ?? options.preset ?? DEFAULT_LOBBY_PRESET_ID }),
        gameMatchID: null,
        createdAt: now,
        startedAt: null,
        startingAt: null,
        startToken: null,
        seats: [seatForAccount(account, now, [])],
      };
      const room = await store.withCreator(account.id, async (queries) => {
        if (requestId) {
          try {
            return await queries.readLobby(id);
          } catch (error) {
            if (error?.code !== "LOBBY_NOT_FOUND") throw error;
          }
        }
        const [existing] = await accountRooms(queries, account.id, now);
        if (existing) return existing;
        const since = new Date(now.getTime() - 60 * 60_000);
        if (await queries.countRecentLobbies(account.id, since) >= MAX_LOBBIES_PER_ACCOUNT_PER_HOUR) {
          throw lobbyErrors.tooManyLobbies("You've opened a lot of lobbies this hour. Try again later.");
        }
        if (!await queries.insertLobby(record)) throw new Error("Lobby ID already exists.");
        return record;
      });
      return { lobbyId: room.id, lobbyUrl: getLobbyUrl(room.id), lobby: view(room, account, now) };
    },

    async listAccountRooms({ account, now }) {
      if (!account) return [];
      const rooms = await accountRooms(store, account.id, now);
      return rooms.map((room) => summarizeLobby(room, now));
    },

    // Rendering or prefetching a route must not check a seat in.
    async preview({ lobbyId, account, now }) {
      return view(sweepVisits(await store.readLobby(lobbyId), { now }), account, now);
    },

    // Most reads change nothing, so they skip the row lock. Only a read that
    // has something to write (a check-in, a lapsed seat) takes it.
    async get({ lobbyId, account, now }) {
      const stored = await store.readLobby(lobbyId);
      const next = touchSeat(sweepVisits(stored, { now }), account?.id, now);
      if (!lobbyRecordChanged(stored, next)) return view(stored, account, now);
      return store.withLobby(lobbyId, (current) => {
        const record = touchSeat(sweepVisits(current, { now }), account?.id, now);
        return { record, value: view(record, account, now) };
      });
    },

    async sendMessage({ lobbyId, account, text, requestId, retryAfter, now }) {
      const draft = typeof text === "string" ? text.trim() : "";
      if (!draft || draft.length > 280) throw lobbyErrors.invalid("Enter a message of up to 280 characters.");
      const message = moderateChat(draft);
      if (message === null) throw lobbyErrors.invalid(CHAT_BLOCKED);
      if (typeof requestId !== "string" || !/^[a-f0-9-]{36}$/i.test(requestId)) {
        throw lobbyErrors.invalid("Missing message ID.");
      }
      return store.withLobby(lobbyId, (current) => {
        const swept = sweepVisits(current, { now });
        requireOpen(swept, now);
        if (swept.kicks?.[account.id]?.outside) throw lobbyErrors.kicked();
        const seat = findSeat(swept, account.id);
        const id = createHash("sha256").update(JSON.stringify([lobbyId, account.id, requestId])).digest("base64url");
        const previous = swept.messages ?? [];
        if (previous.some((entry) => entry.id === id)) return { record: swept, value: { id } };
        if (retryAfter !== undefined && !canRetryLobbyChat(previous, retryAfter)) throw lobbyErrors.chatDeliveryUnknown();
        const entry = { id, requestId, authorId: account.id, name: seat?.name ?? account.currentUsername,
          emoji: seat?.emoji ?? account.avatarEmoji, color: seat?.color ?? account.avatarColor, text: message };
        const record = appendEntry(touchSeat(swept, account.id, now), entry);
        return { record, value: { id } };
      });
    },

    async join({ lobbyId, account, now, spectateIfFull = false, rejoin = false }) {
      return store.withLobby(lobbyId, (current) => {
        let swept = sweepVisits(current, { now });
        const kick = swept.kicks?.[account.id];
        if (kick?.outside) {
          if (!rejoin || kick.count >= 2) return { record: swept, value: view(swept, account, now) };
          requireOpen(swept, now);
          swept = { ...swept, kicks: { ...swept.kicks, [account.id]: { count: kick.count, outside: false } } };
        }
        const occupied = occupiedLobbySeats(swept);
        if (occupied.some((seat) => seat.accountId === account.id)) {
          const record = touchSeat(swept, account.id, now);
          return { record, value: view(record, account, now) };
        }
        requireOpen(swept, now);
        if (occupied.length >= swept.seatCount) {
          if (!spectateIfFull) throw lobbyErrors.full();
          if (kick?.outside) {
            const spectator = { name: account.currentUsername, color: account.avatarColor };
            const entry = activityEntry("join", spectator, " rejoined as a spectator.");
            swept = appendEntry({
              ...swept, kicks: { ...swept.kicks, [account.id]: { count: kick.count, outside: false, spectatorKey: entry.id, ...spectator } },
            }, { ...entry, authorId: account.id });
          }
          return { record: swept, value: view(swept, account, now) };
        }
        const seat = seatForAccount(account, now, occupied.map((other) => other.color));
        const available = logDepartures(swept, { ...swept, seats: occupied });
        const kicks = kick?.spectatorKey
          ? { ...swept.kicks, [account.id]: { count: kick.count, outside: false } } : swept.kicks;
        const record = activity({ ...available, kicks, seats: [...occupied, seat] }, "join", seat, " joined the lobby.");
        return { record, value: view(record, account, now) };
      });
    },

    async remove({ lobbyId, account, seatKey, now }) {
      return store.withLobby(lobbyId, (current) => {
        const swept = sweepVisits(current, { now });
        requireOpen(swept, now);
        requireHost(swept, account);
        const removed = swept.seats.find((seat) => seat.accountId !== account.id && seatKeyFor(swept, seat) === seatKey);
        const spectator = !removed && typeof seatKey === "string"
          ? Object.entries(swept.kicks ?? {}).find(([, kick]) => kick.spectatorKey === seatKey) : null;
        if (!removed && !spectator) return { record: swept, value: view(swept, account, now) };
        const target = removed?.accountId ?? spectator[0];
        const kickedPlayer = removed ?? spectator[1];
        const count = (swept.kicks?.[target]?.count ?? 0) + 1;
        const record = activity({
          ...swept,
          seats: swept.seats.filter((seat) => seat.accountId !== target),
          kicks: { ...swept.kicks, [target]: { count, outside: true } },
        }, "kick", findSeat(swept, account.id), " kicked ", kickedPlayer, ".");
        return { record, value: view(record, account, now) };
      });
    },

    async pagePresence({ lobbyId, account, seatKey, pageId, open, now }) {
      if (typeof open !== "boolean" || typeof pageId !== "string" || !/^[a-f0-9-]{36}$/i.test(pageId)) {
        throw lobbyErrors.invalid("Invalid lobby page.");
      }
      return store.withLobby(lobbyId, (current) => {
        const record = sweepVisits(current, { now });
        const seat = findSeat(record, account.id);
        if (!seat || record.status !== LOBBY_STATUS.OPEN || isLobbyStarting(record, now) ||
            seatKey !== seatKeyFor(record, seat)) return { record, value: {} };

        const at = now.getTime();
        const pages = Object.fromEntries(Object.entries(seat.pagePresence ?? {})
          .filter(([, page]) => at - page.at < LOBBY_SEAT_TIMEOUT_MS));
        // A delayed check-in cannot revive a page that already departed.
        if (pages[pageId]?.open === false) return { record, value: {} };
        pages[pageId] = { at, open };
        const connected = Object.values(pages).some((page) => page.open);
        const reconnectUntil = connected ? null : seat.reconnectUntil ?? new Date(at + LOBBY_PAGE_RELOAD_GRACE_MS);
        const color = open && seat.reconnectUntil ? pickSeatColor({
          preferred: seat.color, takenColors: occupiedLobbySeats(record).filter((other) => other.accountId !== account.id).map((other) => other.color),
        }) : seat.color;
        const next = replaceSeat(record, account.id, { color, pagePresence: pages, reconnectUntil, ...(open ? { seenAt: now } : {}) });
        return { record: next, value: {} };
      });
    },

    // Leaving hands the lobby on when the host goes; the last one out closes it.
    async leave({ lobbyId, account, seatKey, now }) {
      return store.withLobby(lobbyId, (current) => {
        const swept = sweepVisits(current, { now });
        const seat = findSeat(swept, account.id);
        if (seatKey != null && (!seat || seatKey !== seatKeyFor(swept, seat))) {
          if (swept.seats.some((other) => seatKeyFor(swept, other) === seatKey)) throw lobbyErrors.accountChanged();
          return { record: swept, value: view(swept, account, now) };
        }
        if (swept.status === LOBBY_STATUS.STARTED) throw lobbyErrors.started();
        if (isLobbyStarting(swept, now)) throw lobbyErrors.starting();
        if (swept.status === LOBBY_STATUS.CLOSED || !seat) {
          return { record: swept, value: view(swept, account, now) };
        }
        const record = logDepartures(swept, settleLobbyHost({
          ...swept,
          seats: swept.seats.filter((seat) => seat.accountId !== account.id),
        }));
        return { record, value: view(record, account, now) };
      });
    },

    async close({ lobbyId, account, now }) {
      return store.withLobby(lobbyId, (current) => {
        const swept = sweepVisits(current, { now });
        requireOpen(swept, now);
        requireHost(swept, account);
        const record = { ...swept, status: LOBBY_STATUS.CLOSED, closedReason: LOBBY_CLOSED_REASON.HOST_CLOSED };
        return { record, value: view(record, account, now) };
      });
    },

    // Host only. Any change to the game settings asks the guests to ready up
    // again, so nobody starts a game they didn't agree to.
    async configure({ lobbyId, account, patch, now }) {
      if (!isObject(patch)) throw lobbyErrors.invalid("Changes must be an object.");
      return store.withLobby(lobbyId, (current) => {
        const swept = sweepVisits(current, { now });
        requireOpen(swept, now);
        requireHost(swept, account);
        const host = findSeat(swept, account.id);
        const changesRules = patch.settings != null;
        if (patch.expected && (
          (changesRules && patch.expected.settingsKey !== lobbySettingsKey(swept.settings)) ||
          (changesRules && patch.expected.basePreset != null &&
            patch.expected.basePreset !== readLobbyRulePreferences(swept.settings, swept.rulePreferences).basePreset) ||
          (patch.visibility != null && patch.expected.visibility !== swept.visibility)
        )) {
          throw lobbyErrors.settingsConflict();
        }
        let record = touchSeat(swept, account.id, now);
        if (patch.visibility != null) {
          const visibility = readVisibility(patch.visibility);
          if (visibility !== record.visibility) {
            record = activity({ ...record, visibility }, visibility, host, ` made the lobby ${visibility}.`);
          }
        }
        if (changesRules) {
          const previousPreset = readLobbyRulePreferences(record.settings, record.rulePreferences).basePreset;
          const rules = withSettingsErrors(() => changeLobbyRules(record, patch));
          const changed = !lobbySettingsEqual(rules.settings, record.settings);
          record = { ...record, ...rules, seats: changed ? record.seats.map((seat) => ({ ...seat, ready: false })) : record.seats };
          if (changed || rules.rulePreferences.basePreset !== previousPreset) {
            const updates = describeLobbySettings(rules.settings).filter(({ key }) => swept.settings[key] !== rules.settings[key]);
            const changes = updates.map(({ label, value }) => `${label.toLowerCase()} to ${value}`).join(", ");
            const action = patch.settings?.preset
              ? `applied the ${describeLobbyPreset(patch.settings.preset)} preset`
              : `changed ${changes}`;
            const event = !patch.settings?.preset && updates.length === 1 ? updates[0].key : "rules";
            record = activity(record, event, host, ` ${action}.`);
          }
        }
        return { record, value: view(record, account, now) };
      });
    },

    // A player's own seat: their colour, and (for guests) whether they're ready.
    async updateSeat({ lobbyId, account, patch, now }) {
      if (!isObject(patch)) throw lobbyErrors.invalid("Changes must be an object.");
      return store.withLobby(lobbyId, (current) => {
        const swept = sweepVisits(current, { now });
        requireOpen(swept, now);
        const seat = requireSeat(swept, account);
        if (patch.seatKey != null && patch.seatKey !== seatKeyFor(swept, seat)) throw lobbyErrors.notSeated();
        const isHost = isLobbyHost(swept, account.id);
        const editVersion = seat.editVersion ?? 0;
        if ((patch.isHost != null && patch.isHost !== isHost) ||
            (patch.editVersion != null && patch.editVersion !== editVersion)) throw lobbyErrors.seatChanged();
        if (patch.settingsKey != null && patch.settingsKey !== lobbySettingsKey(swept.settings)) throw lobbyErrors.settingsChanged();
        // A confirmed no-op fences an earlier timed-out write to this version.
        const change = { seenAt: now, editVersion: editVersion + 1 };
        if (patch.color != null) {
          const color = normalizePlayerColorId(patch.color);
          if (!COLOR_IDS.includes(color)) throw lobbyErrors.invalid("Unknown colour.");
          const others = occupiedLobbySeats(swept).filter((seat) => seat.accountId !== account.id);
          if (others.some((seat) => lobbyColorsConflict(seat.color, color))) throw lobbyErrors.colorTaken();
          change.color = color;
        }
        if (patch.ready != null) {
          if (typeof patch.ready !== "boolean") throw lobbyErrors.invalid("ready must be true or false.");
          // Ready agrees to the settings the guest was shown, and only those.
          if (patch.ready && patch.settingsKey !== lobbySettingsKey(swept.settings)) {
            throw lobbyErrors.settingsChanged();
          }
          if (!isHost) change.ready = patch.ready;
        }
        let record = replaceSeat(swept, account.id, change);
        const updatedSeat = findSeat(record, account.id);
        if (change.color && seat.color !== change.color) record = activity(record, "colour", updatedSeat, ` changed colour to ${change.color}.`);
        if (change.ready != null && seat.ready !== change.ready) {
          record = activity(record, change.ready ? "ready" : "unready", updatedSeat, change.ready ? " is ready." : " is no longer ready.");
        }
        return { record, value: view(record, account, now) };
      });
    },

    // Creates the real match with the lobby's settings and seats everyone in it.
    // Each player's game credentials stay in the lobby row until that player's
    // own session collects them through `enter`.
    //
    // The game server is slow next to a row lock, so Start runs in three steps:
    // claim the lobby under the lock (a lease other changes respect), create
    // and fill the match with no lock held, then record the result under the
    // lock if the lease is still ours. A failed start gives the lease back.
    async start({ lobbyId, account, now, checkOnly = false }) {
      const token = makeStartToken();
      const claimed = await store.withLobby(lobbyId, (current) => {
        const swept = sweepVisits(current, { now });
        requireOpen(swept, now);
        requireHost(swept, account);
        if (!canStartLobby(swept)) {
          const empty = occupiedLobbySeats(swept).length < swept.seatCount;
          const waiting = occupiedLobbySeats(swept).filter((seat) => seat.accountId !== account.id && !seat.ready);
          const entry = empty ? activityEntry("waiting", "Waiting for an opponent to join.")
            : activityEntry("waiting", "Waiting for ", ...waiting.flatMap((seat, i) => i ? [" and ", seat] : [seat]), " to be ready.");
          const last = swept.messages?.at(-1);
          const record = last?.kind === "activity" && last.text === entry.text ? swept : appendEntry(swept, entry);
          return { record, value: { blocked: empty ? "notFull" : "notReady" } };
        }
        if (checkOnly) return { record: swept, value: { checked: true } };
        const record = { ...swept, startingAt: now, startToken: token };
        return { record, value: record };
      });

      if (claimed.checked) return claimed;
      if (claimed.blocked) throw lobbyErrors[claimed.blocked]();

      const ordered = orderLobbySeatsForGame({
        seats: claimed.seats,
        hostAccountId: claimed.hostAccountId,
        firstPlayer: claimed.settings.firstPlayer,
        random,
      });
      const seated = new Map();
      let matchID = null;
      try {
        matchID = await games.create({
          numPlayers: claimed.seatCount,
          setupData: buildLobbyGameSetupData({ settings: claimed.settings, lobbyId: claimed.id }),
        });
        for (const [index, seat] of ordered.entries()) {
          const playerID = String(index);
          const credentials = await games.join({
            matchID,
            playerID,
            account: {
              id: seat.accountId,
              currentUsername: seat.name,
              avatarEmoji: seat.emoji,
              avatarColor: seat.color,
            },
          });
          seated.set(seat.accountId, { gamePlayerID: playerID, gameCredentials: credentials });
        }
      } catch (error) {
        logger.warn?.("Failed to start a lobby's game", { lobbyId, matchID, error });
        await store
          .withLobby(lobbyId, (current) =>
            current.startToken === token
              ? { record: { ...current, startingAt: null, startToken: null } }
              : { record: current }
          )
          .catch((releaseError) => logger.warn?.("Failed to release a lobby's start", { lobbyId, error: releaseError }));
        throw lobbyErrors.startFailed();
      }

      const result = await store.withLobby(lobbyId, (current) => {
        // The lease lapsed and something else happened to the lobby meanwhile.
        if (current.startToken !== token || current.status !== LOBBY_STATUS.OPEN) {
          logger.warn?.("A lobby's start lost its lease; its match is unused", { lobbyId, matchID });
          throw lobbyErrors.startFailed();
        }
        const record = {
          ...current,
          status: LOBBY_STATUS.STARTED,
          gameMatchID: matchID,
          startedAt: now,
          startingAt: null,
          startToken: null,
          seats: current.seats.map((seat) => ({ ...seat, ...seated.get(seat.accountId) })),
        };
        const own = seated.get(account.id);
        return {
          record,
          value: {
            lobby: view(record, account, now),
            game: { matchID, playerID: own.gamePlayerID, credentials: own.gameCredentials },
          },
        };
      });

      // Its own connection, after the lobby's is back in the pool.
      try {
        await pauseAlerts({ accountIds: claimed.seats.map((seat) => seat.accountId), matchID });
      } catch (error) {
        logger.warn?.("Failed to pause match alerts for a started lobby", { lobbyId, matchID, error });
      }
      return result;
    },

    async returnFromMatch({ matchID, account, now }) {
      const room = await store.findRematchRoom(matchID, account.id);
      if (!room || room.status === LOBBY_STATUS.CLOSED) return null;
      if (room.status === LOBBY_STATUS.STARTED) {
        if (room.visibility !== LOBBY_VISIBILITY.PRIVATE) return null;
        if (!room.archived && !(await games.isFinished(matchID))) {
          throw lobbyErrors.rematchUnavailable();
        }
      }

      // Both players may click together. Recheck the round and membership
      // under the same lock used by Start, and reset the seats only once.
      return store.withLobby(room.id, (current) => {
        if (current.gameMatchID !== matchID || !findSeat(current, account.id)) return { value: null };
        if (current.status === LOBBY_STATUS.OPEN) {
          const swept = sweepVisits(current, { now });
          if (swept.status !== LOBBY_STATUS.OPEN || !findSeat(swept, account.id)) {
            return { record: swept, value: null };
          }
          return { record: touchSeat(swept, account.id, now), value: room.id };
        }
        if (current.status !== LOBBY_STATUS.STARTED || current.visibility !== LOBBY_VISIBILITY.PRIVATE) {
          return { value: null };
        }
        const record = {
          ...current,
          status: LOBBY_STATUS.OPEN,
          startedAt: null,
          seats: current.seats.map((seat) => ({
            ...seat,
            awaitingReturn: seat.accountId !== account.id,
            ready: false,
            seenAt: now,
            pagePresence: {},
            reconnectUntil: null,
            gamePlayerID: null,
            gameCredentials: null,
          })),
        };
        return { record, value: room.id };
      });
    },

    // Hands a seated player their seat in the started game.
    async enter({ lobbyId, account, now }) {
      return store.withLobby(lobbyId, (record) => {
        if (record.status !== LOBBY_STATUS.STARTED) {
          throw lobbyErrors.invalid("This game hasn't started yet.");
        }
        const seat = requireSeat(record, account);
        return {
          record,
          value: {
            lobby: view(record, account, now),
            game: { matchID: record.gameMatchID, playerID: seat.gamePlayerID, credentials: seat.gameCredentials },
          },
        };
      });
    },

    // Open public lobbies to join and live public games to watch.
    async listPublic({ now, liveLimit = 12 }) {
      await sweepAbandoned(now);
      const [records, live] = await Promise.all([
        store.listOpenPublicLobbies({ seenSince: new Date(now.getTime() - LOBBY_SEAT_TIMEOUT_MS) }),
        listLive(now, liveLimit),
      ]);
      const open = records
        .map((stored) => sweepLobby(stored, { now }))
        .filter((room) => room.status === LOBBY_STATUS.OPEN && occupiedLobbySeats(room).length < room.seatCount)
        .map((room) => summarizeLobby(room, now));
      return { open, live };
    },
  };
};
