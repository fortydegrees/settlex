import { randomBytes } from "node:crypto";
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
  orderLobbySeatsForGame,
  resolveLobbyPreset,
} from "../../shared/lobbySettings.js";
import {
  LOBBY_CLOSED_REASON,
  LOBBY_LIVE_LISTING_WINDOW_MS,
  LOBBY_SEEN_WRITE_INTERVAL_MS,
  LOBBY_STATUS,
  LOBBY_VISIBILITY,
  canStartLobby,
  findSeat,
  isLobbyHost,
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
import { createLobbyStore } from "./lobbyStore.js";

export const LOBBY_SEAT_COUNT = 2;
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

const requireOpen = (record) => {
  if (record.status === LOBBY_STATUS.CLOSED) throw lobbyErrors.closed();
  if (record.status === LOBBY_STATUS.STARTED) throw lobbyErrors.started();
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

export const createGameServerLobbyGames = ({ fetchImpl = fetch, baseUrl } = {}) => ({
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
});

export const createLobbyService = ({
  store = createLobbyStore(),
  games = createGameServerLobbyGames(),
  pauseAlerts = pauseMatchAlertsForAccounts,
  random = Math.random,
  makeLobbyId = newLobbyId,
  logger = console,
} = {}) => {
  const view = (record, account, now) => presentLobby(record, { viewerAccountId: account?.id, now });

  return {
    async create({ account, options = {}, now }) {
      if (!isObject(options)) throw lobbyErrors.invalid("Lobby options must be an object.");
      const visibility = readVisibility(options.visibility ?? LOBBY_VISIBILITY.PRIVATE);
      const settings = withSettingsErrors(() =>
        options.settings == null
          ? resolveLobbyPreset(options.preset ?? DEFAULT_LOBBY_PRESET_ID)
          : applyLobbySettingsPatch(resolveLobbyPreset(options.preset ?? DEFAULT_LOBBY_PRESET_ID), options.settings)
      );
      const record = {
        id: makeLobbyId(),
        visibility,
        status: LOBBY_STATUS.OPEN,
        closedReason: null,
        hostAccountId: account.id,
        seatCount: LOBBY_SEAT_COUNT,
        settings,
        gameMatchID: null,
        createdAt: now,
        startedAt: null,
        seats: [seatForAccount(account, now, [])],
      };
      await store.insertLobby(record);
      return { lobbyId: record.id, lobbyUrl: getLobbyUrl(record.id), lobby: view(record, account, now) };
    },

    async get({ lobbyId, account, now }) {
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
        requireOpen(swept);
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
        requireOpen(swept);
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
        requireOpen(swept);
        requireHost(swept, account);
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
        requireOpen(swept);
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
          if (!isLobbyHost(swept, account.id)) change.ready = patch.ready;
        }
        const record = replaceSeat(swept, account.id, change);
        return { record, value: view(record, account, now) };
      });
    },

    // Creates the real match with the lobby's settings and seats everyone in it.
    // Each player's game credentials stay in the lobby row until that player's
    // own session collects them through `enter`.
    async start({ lobbyId, account, now }) {
      return store.withLobby(lobbyId, async (current) => {
        const swept = sweepLobby(current, { now });
        requireOpen(swept);
        requireHost(swept, account);
        if (swept.seats.length < swept.seatCount) throw lobbyErrors.notFull();
        if (!canStartLobby(swept)) throw lobbyErrors.notReady();

        const ordered = orderLobbySeatsForGame({
          seats: swept.seats,
          hostAccountId: swept.hostAccountId,
          firstPlayer: swept.settings.firstPlayer,
          random,
        });
        const matchID = await games.create({
          numPlayers: swept.seatCount,
          setupData: buildLobbyGameSetupData({ settings: swept.settings, lobbyId: swept.id }),
        });
        const seated = new Map();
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

        try {
          await pauseAlerts({ accountIds: swept.seats.map((seat) => seat.accountId), matchID });
        } catch (error) {
          logger.warn?.("Failed to pause match alerts for a started lobby", { lobbyId, matchID, error });
        }

        const record = {
          ...swept,
          status: LOBBY_STATUS.STARTED,
          gameMatchID: matchID,
          startedAt: now,
          seats: swept.seats.map((seat) => ({ ...seat, ...seated.get(seat.accountId) })),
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

    // Open public lobbies to join, and started public games to watch.
    async listPublic({ now, liveLimit = 12 }) {
      const records = await store.listPublicLobbies({
        startedSince: new Date(now.getTime() - LOBBY_LIVE_LISTING_WINDOW_MS),
      });
      const open = [];
      const startedRecords = [];
      for (const stored of records) {
        const record = sweepLobby(stored, { now });
        if (record.status === LOBBY_STATUS.OPEN && record.seats.length < record.seatCount) {
          open.push(record);
        } else if (record.status === LOBBY_STATUS.STARTED && record.gameMatchID) {
          startedRecords.push(record);
        }
      }
      const live = [];
      for (const record of startedRecords.slice(0, liveLimit)) {
        try {
          if (await games.isLive(record.gameMatchID)) live.push(record);
        } catch (error) {
          logger.warn?.("Failed to check a started lobby's game", { lobbyId: record.id, error });
        }
      }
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
      return { open: open.map(summarize), live: live.map(summarize) };
    },
  };
};
