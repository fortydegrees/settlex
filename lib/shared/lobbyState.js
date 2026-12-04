import {
  closestLobbyPreset,
  lobbySettingsKey,
  matchLobbyPreset,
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
export const LOBBY_SEEN_WRITE_INTERVAL_MS = 15_000;
export const LOBBY_LIVE_LISTING_WINDOW_MS = 6 * 60 * 60_000;
// Start claims the lobby for this long while it creates the game, then lets go
// of the row lock. A start that dies part-way frees the lobby when it lapses.
export const LOBBY_START_LEASE_MS = 45_000;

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
  accountChanged: () => new LobbyError("Switch back to the account that was in this lobby.", { status: 409, code: "ACCOUNT_CHANGED" }),
  notSeated: () => new LobbyError("You don't have a seat in this lobby.", { status: 403, code: "NOT_SEATED" }),
  notHost: () => new LobbyError("Only the host can do that.", { status: 403, code: "NOT_HOST" }),
  notFull: () => new LobbyError("Every seat must be filled to start.", { status: 409, code: "LOBBY_NOT_FULL" }),
  notReady: () => new LobbyError("Everyone must be ready to start.", { status: 409, code: "NOT_READY" }),
  startFailed: () => new LobbyError("The game couldn't be started. Try again.", { status: 503, code: "START_FAILED" }),
  starting: () => new LobbyError("The game is starting.", { status: 409, code: "LOBBY_STARTING" }),
  settingsConflict: () => new LobbyError("The lobby settings changed while you were editing.", { status: 409, code: "LOBBY_SETTINGS_CONFLICT" }),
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

// Drops seats that stopped checking in, passes the host role on when the host
// is gone, and closes a lobby nobody is left in. Started and closed lobbies are
// history and never change here.
// A lobby that is starting keeps its seats until the start lands or lapses.
export const sweepLobby = (record, { now }) => {
  if (record.status !== LOBBY_STATUS.OPEN || isLobbyStarting(record, now)) return record;
  const seats = record.seats.filter((seat) => msSince(seat.seenAt, now) < LOBBY_SEAT_TIMEOUT_MS);
  return settleLobbyHost({ ...record, seats });
};

// After seats change: keep the host if still seated, otherwise hand the lobby
// to whoever has waited longest, or close it when it is empty.
export const settleLobbyHost = (record) => {
  if (record.status !== LOBBY_STATUS.OPEN) return record;
  if (record.seats.length === 0) {
    return { ...record, status: LOBBY_STATUS.CLOSED, closedReason: LOBBY_CLOSED_REASON.EMPTY };
  }
  if (record.seats.some((seat) => seat.accountId === record.hostAccountId)) return record;
  const [nextHost] = [...record.seats].sort(
    (left, right) => new Date(left.joinedAt) - new Date(right.joinedAt)
  );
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
  lobbyGuests(record).every((seat) => seat.ready);

// What one viewer may see. Credentials never leave the server here; account
// IDs don't either, only whether a seat is the viewer's own.
export const presentLobby = (record, { viewerAccountId = null, now }) => {
  const settings = normalizeLobbySettings(record.settings);
  const preset = matchLobbyPreset(settings);
  const viewerSeat = findSeat(record, viewerAccountId);
  const viewerIsHost = Boolean(viewerSeat) && isLobbyHost(record, viewerAccountId);
  const seats = record.seats.map((seat) => ({
    name: seat.name ?? "Player",
    emoji: seat.emoji ?? "",
    color: seat.color ?? null,
    isHost: seat.accountId === record.hostAccountId,
    isYou: seat.accountId === viewerAccountId,
    ready: seat.accountId === record.hostAccountId ? null : Boolean(seat.ready),
    away: record.status === LOBBY_STATUS.OPEN && msSince(seat.seenAt, now) >= LOBBY_SEAT_AWAY_MS,
  }));
  return {
    id: record.id,
    visibility: record.visibility,
    status: record.status,
    closedReason: record.closedReason ?? null,
    seatCount: record.seatCount,
    settings,
    preset,
    basePreset: preset === "custom" ? closestLobbyPreset(settings) : preset,
    seats,
    settingsKey: lobbySettingsKey(settings),
    starting: isLobbyStarting(record, now),
    canStart: canStartLobby(record) && !isLobbyStarting(record, now),
    gameMatchID: record.status === LOBBY_STATUS.STARTED ? record.gameMatchID ?? null : null,
    viewer: {
      seated: Boolean(viewerSeat),
      isHost: viewerIsHost,
    },
  };
};

export const isLobbyId = (value) => typeof value === "string" && /^[A-Za-z0-9_-]{6,32}$/.test(value);
