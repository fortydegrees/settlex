import { createHash, randomBytes } from "node:crypto";
import {
  PLAYER_COLOR_OPTIONS,
  normalizePlayerColorId,
} from "../../../app/_features/theme/playerColors.js";
import { colorsConflict } from "../../../app/_features/theme/playerColorsInGame.js";
import {
  DEFAULT_LOBBY_PRESET_ID,
  LobbySettingsError,
  applyLobbySettingsPatch,
  buildLobbyGameSetupData,
  lobbySettingsEqual,
  lobbySettingsKey,
  orderLobbySeatsForGame,
  resolveLobbyPreset,
} from "../../shared/lobbySettings.js";
import {
  LOBBY_CLOSED_REASON,
  LOBBY_LIVE_LISTING_WINDOW_MS,
  LOBBY_SEAT_TIMEOUT_MS,
  LOBBY_SEEN_WRITE_INTERVAL_MS,
  LOBBY_START_LEASE_MS,
  LOBBY_STATUS,
  LOBBY_VISIBILITY,
  canStartLobby,
  findSeat,
  isLobbyHost,
  isLobbyStarting,
  lobbyErrors,
  presentLobby,
  settleLobbyHost,
  sweepLobby,
} from "../../shared/lobbyState.js";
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
// Guest accounts are free, so each account may host only a few lobbies.
export const MAX_OPEN_LOBBIES_PER_ACCOUNT = 3;
export const MAX_LOBBIES_PER_ACCOUNT_PER_HOUR = 20;
// The game server must answer within this, or the request is given up.
export const GAME_SERVER_TIMEOUT_MS = 8_000;
const LIVE_CHECK_CACHE_MS = 30_000;
const PUBLIC_LIST_CACHE_MS = 3_000;
const ABANDONED_SWEEP_INTERVAL_MS = 60_000;
const COLOR_IDS = PLAYER_COLOR_OPTIONS.map((option) => option.id);

export const getLobbyUrl = (lobbyId) => `/lobby/${encodeURIComponent(lobbyId)}`;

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
  const isFree = (color) => !takenColors.some((taken) => colorsConflict(taken, color));
  const wanted = normalizePlayerColorId(preferred);
  if (COLOR_IDS.includes(wanted) && isFree(wanted)) return wanted;
  return COLOR_IDS.find(isFree) ?? COLOR_IDS[0];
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
  if (!seat) throw lobbyErrors.notSeated();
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
  if (!seat || record.status !== LOBBY_STATUS.OPEN) return record;
  if (now - new Date(seat.seenAt) < LOBBY_SEEN_WRITE_INTERVAL_MS) return record;
  return replaceSeat(record, accountId, { seenAt: now });
};

// Every game-server request gets a deadline, so a slow game server can't hold
// a web request (or anything it holds) indefinitely.
const withTimeout = (fetchImpl, timeoutMs) => (url, init = {}) =>
  fetchImpl(url, { ...init, signal: init.signal ?? AbortSignal.timeout(timeoutMs) });

export const createGameServerLobbyGames = ({ fetchImpl: rawFetch = fetch, baseUrl, timeoutMs = GAME_SERVER_TIMEOUT_MS } = {}) => {
  const fetchImpl = withTimeout(rawFetch, timeoutMs);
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
  async isLive(matchID) {
    try {
      const match = await getLiveMatch({ matchID, fetchImpl, baseUrl });
      return !match?.gameover;
    } catch (error) {
      if (error?.status === 404 || error?.status === 410) return false;
      throw error;
    }
  },
  };
};

export const createLobbyService = ({
  store = createLobbyStore(),
  games = createGameServerLobbyGames(),
  pauseAlerts = pauseMatchAlertsForAccounts,
  random = Math.random,
  makeLobbyId = newLobbyId,
  makeStartToken = () => randomBytes(12).toString("base64url"),
  logger = console,
} = {}) => {
  const view = (record, account, now) => presentLobby(record, { viewerAccountId: account?.id, now });
  const liveChecks = new Map();
  let publicListCache = null;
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
      const result = (record) => ({ lobbyId: id, lobbyUrl: getLobbyUrl(id), lobby: view(record, account, now) });
      const getPrevious = async () => {
        if (!requestId) return null;
        try {
          return result(await store.readLobby(id));
        } catch (error) {
          if (error?.code !== "LOBBY_NOT_FOUND") throw error;
          return null;
        }
      };
      const previous = await getPrevious();
      if (previous) return previous;
      const hosted = await store.countHostedLobbies({
        accountId: account.id,
        seenSince: new Date(now.getTime() - LOBBY_SEAT_TIMEOUT_MS),
        createdSince: new Date(now.getTime() - 60 * 60_000),
      });
      if (hosted.open >= MAX_OPEN_LOBBIES_PER_ACCOUNT || hosted.recent >= MAX_LOBBIES_PER_ACCOUNT_PER_HOUR) {
        const concurrent = await getPrevious();
        if (concurrent) return concurrent;
      }
      if (hosted.open >= MAX_OPEN_LOBBIES_PER_ACCOUNT) {
        throw lobbyErrors.tooManyLobbies(`You already have ${hosted.open} open lobbies. Close one first.`);
      }
      if (hosted.recent >= MAX_LOBBIES_PER_ACCOUNT_PER_HOUR) {
        throw lobbyErrors.tooManyLobbies("You've opened a lot of lobbies this hour. Try again later.");
      }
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
        gameMatchID: null,
        createdAt: now,
        startedAt: null,
        startingAt: null,
        startToken: null,
        seats: [seatForAccount(account, now, [])],
      };
      if (await store.insertLobby(record) === false) {
        if (!requestId) throw new Error("Lobby ID already exists.");
        return result(await store.readLobby(id));
      }
      return result(record);
    },

    // Most reads change nothing, so they skip the row lock. Only a read that
    // has something to write (a check-in, a lapsed seat) takes it.
    async get({ lobbyId, account, now }) {
      const stored = await store.readLobby(lobbyId);
      const next = touchSeat(sweepLobby(stored, { now }), account?.id, now);
      if (!lobbyRecordChanged(stored, next)) return view(stored, account, now);
      return store.withLobby(lobbyId, (current) => {
        const record = touchSeat(sweepLobby(current, { now }), account?.id, now);
        return { record, value: view(record, account, now) };
      });
    },

    async join({ lobbyId, account, now }) {
      return store.withLobby(lobbyId, (current) => {
        const swept = sweepLobby(current, { now });
        if (findSeat(swept, account.id)) {
          const record = touchSeat(swept, account.id, now);
          return { record, value: view(record, account, now) };
        }
        requireOpen(swept, now);
        if (swept.seats.length >= swept.seatCount) throw lobbyErrors.full();
        const seat = seatForAccount(account, now, swept.seats.map((other) => other.color));
        const record = { ...swept, seats: [...swept.seats, seat] };
        return { record, value: view(record, account, now) };
      });
    },

    // Leaving hands the lobby on when the host goes; the last one out closes it.
    async leave({ lobbyId, account, now }) {
      return store.withLobby(lobbyId, (current) => {
        const swept = sweepLobby(current, { now });
        if (swept.status === LOBBY_STATUS.STARTED) throw lobbyErrors.started();
        if (isLobbyStarting(swept, now)) throw lobbyErrors.starting();
        if (swept.status === LOBBY_STATUS.CLOSED || !findSeat(swept, account.id)) {
          return { record: swept, value: view(swept, account, now) };
        }
        const record = settleLobbyHost({
          ...swept,
          seats: swept.seats.filter((seat) => seat.accountId !== account.id),
        });
        return { record, value: view(record, account, now) };
      });
    },

    async close({ lobbyId, account, now }) {
      return store.withLobby(lobbyId, (current) => {
        const swept = sweepLobby(current, { now });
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
        const swept = sweepLobby(current, { now });
        requireOpen(swept, now);
        requireHost(swept, account);
        if (patch.expected && (
          (patch.settings != null && patch.expected.settingsKey !== lobbySettingsKey(swept.settings)) ||
          (patch.visibility != null && patch.expected.visibility !== swept.visibility)
        )) {
          throw lobbyErrors.settingsConflict();
        }
        let record = touchSeat(swept, account.id, now);
        if (patch.visibility != null) {
          record = { ...record, visibility: readVisibility(patch.visibility) };
        }
        if (patch.settings != null) {
          const settings = withSettingsErrors(() => applyLobbySettingsPatch(record.settings, patch.settings));
          if (!lobbySettingsEqual(settings, record.settings)) {
            record = {
              ...record,
              settings,
              seats: record.seats.map((seat) => ({ ...seat, ready: false })),
            };
          }
        }
        return { record, value: view(record, account, now) };
      });
    },

    // A player's own seat: their colour, and (for guests) whether they're ready.
    async updateSeat({ lobbyId, account, patch, now }) {
      if (!isObject(patch)) throw lobbyErrors.invalid("Changes must be an object.");
      return store.withLobby(lobbyId, (current) => {
        const swept = sweepLobby(current, { now });
        requireOpen(swept, now);
        requireSeat(swept, account);
        const change = { seenAt: now };
        if (patch.color != null) {
          const color = normalizePlayerColorId(patch.color);
          if (!COLOR_IDS.includes(color)) throw lobbyErrors.invalid("Unknown colour.");
          const others = swept.seats.filter((seat) => seat.accountId !== account.id);
          if (others.some((seat) => colorsConflict(seat.color, color))) throw lobbyErrors.colorTaken();
          change.color = color;
        }
        if (patch.ready != null) {
          if (typeof patch.ready !== "boolean") throw lobbyErrors.invalid("ready must be true or false.");
          // Ready agrees to the settings the guest was shown, and only those.
          if (patch.ready && patch.settingsKey !== lobbySettingsKey(swept.settings)) {
            throw lobbyErrors.settingsChanged();
          }
          if (!isLobbyHost(swept, account.id)) change.ready = patch.ready;
        }
        const record = replaceSeat(swept, account.id, change);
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
    async start({ lobbyId, account, now }) {
      const token = makeStartToken();
      const claimed = await store.withLobby(lobbyId, (current) => {
        const swept = sweepLobby(current, { now });
        requireOpen(swept, now);
        requireHost(swept, account);
        if (swept.seats.length < swept.seatCount) throw lobbyErrors.notFull();
        if (!canStartLobby(swept)) throw lobbyErrors.notReady();
        const record = { ...swept, startingAt: now, startToken: token };
        return { record, value: record };
      });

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

    // Open public lobbies to join, and started public games to watch. Everyone
    // on /lobbies polls this, so the answer is shared for a few seconds.
    async listPublic({ now, liveLimit = 12 }) {
      if (publicListCache && now.getTime() - publicListCache.at < PUBLIC_LIST_CACHE_MS) {
        return publicListCache.value;
      }
      await sweepAbandoned(now);
      const [openRecords, startedRecords] = await Promise.all([
        store.listOpenPublicLobbies({ seenSince: new Date(now.getTime() - LOBBY_SEAT_TIMEOUT_MS) }),
        store.listStartedPublicLobbies({
          startedSince: new Date(now.getTime() - LOBBY_LIVE_LISTING_WINDOW_MS),
          limit: liveLimit,
        }),
      ]);
      const open = openRecords
        .map((stored) => sweepLobby(stored, { now }))
        .filter((record) => record.status === LOBBY_STATUS.OPEN && record.seats.length < record.seatCount);
      const checks = await Promise.all(
        startedRecords.map(async (record) => {
          try {
            return (await isLiveCached(record.gameMatchID, now)) ? record : null;
          } catch (error) {
            logger.warn?.("Failed to check a started lobby's game", { lobbyId: record.id, error });
            return null;
          }
        })
      );
      const live = checks.filter(Boolean);
      const summarize = (record) => {
        const presented = presentLobby(record, { now });
        return {
          id: record.id,
          lobbyUrl: getLobbyUrl(record.id),
          hostName: presented.seats.find((seat) => seat.isHost)?.name ?? null,
          players: presented.seats.map(({ name, emoji, color }) => ({ name, emoji, color })),
          seatCount: record.seatCount,
          settings: presented.settings,
          preset: presented.preset,
          basePreset: presented.basePreset,
          gameMatchID: presented.gameMatchID,
        };
      };
      const value = { open: open.map(summarize), live: live.map(summarize) };
      publicListCache = { at: now.getTime(), value };
      return value;
    },
  };
};
