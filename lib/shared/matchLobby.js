// Custom game lobbies, built on boardgame.io's own match seats.
//
// A lobby is an ordinary live match created with `setupData.matchKind ===
// "lobby"`. Its options (mode, board, visibility, host) are fixed in setupData
// at creation. The only state that changes before the game starts lives in the
// host seat's player data, `data.lobby`: when the host was last seen and when
// they pressed Start. Players hold real seats (and credentials) from the moment
// they join, but no client connects to the game until the lobby has started,
// so the engine's preGame phase only begins once the host starts it.

import { isLiveSeatOccupied, sanitizeDisplayName } from "./playerIdentity.js";

export const LOBBY_MATCH_KIND = "lobby";
export const LOBBY_VISIBILITY = Object.freeze({ PRIVATE: "private", PUBLIC: "public" });

// A lobby whose host has not been seen for this long is closed: the host closed
// the tab or lost the link. Public lists use the much shorter listing window.
export const LOBBY_HOST_TIMEOUT_MS = 10 * 60 * 1000;
export const LOBBY_LISTING_HOST_WINDOW_MS = 60 * 1000;
export const LOBBY_HEARTBEAT_INTERVAL_MS = 20 * 1000;

export const LOBBY_STATUS = Object.freeze({
  OPEN: "open", // waiting for players
  FULL: "full", // every seat taken; the host can start
  STARTED: "started", // the game is on: seated players play, others spectate
  CLOSED: "closed", // host left, timed out, or this is not a lobby
});

export const LOBBY_CLOSED_MESSAGE = "This lobby has closed.";

export const getLobbySetupData = (match = {}) =>
  match?.metadata?.setupData ?? match?.setupData ?? null;

export const isLobbyMatch = (match = {}) =>
  getLobbySetupData(match)?.matchKind === LOBBY_MATCH_KIND;

export const getLobbyConfig = (match = {}) =>
  isLobbyMatch(match) ? getLobbySetupData(match)?.lobby ?? null : null;

export const listMatchSeats = (match = {}) => {
  const raw = match?.players;
  const players = Array.isArray(raw) ? raw : Object.values(raw ?? {});
  return players
    .filter((player) => player && player.id != null)
    .sort((a, b) => Number(a.id) - Number(b.id));
};

const toTimeMs = (value) => {
  if (value == null) return null;
  const ms = value instanceof Date ? value.getTime() : new Date(value).getTime();
  return Number.isFinite(ms) ? ms : null;
};

export const buildLobbySetupData = ({
  mode,
  boardSourceId,
  visibility,
  hostAccountId,
  hostSeatId,
  nowIso,
} = {}) => ({
  modeId: mode.id,
  rulesetId: mode.rulesetId,
  boardSourceId: boardSourceId ?? mode.boardSourceId,
  matchKind: LOBBY_MATCH_KIND,
  lobby: {
    visibility:
      visibility === LOBBY_VISIBILITY.PUBLIC ? LOBBY_VISIBILITY.PUBLIC : LOBBY_VISIBILITY.PRIVATE,
    hostAccountId: hostAccountId ?? null,
    hostSeatId: String(hostSeatId),
    createdAt: nowIso ?? null,
  },
});

const toSeat = (player, hostSeatId) => {
  const occupied = isLiveSeatOccupied(player);
  return {
    id: String(player.id),
    occupied,
    isHost: String(player.id) === hostSeatId,
    name: occupied ? sanitizeDisplayName(player.name) || player.name : null,
    accountId: occupied ? player?.data?.accountId ?? null : null,
    avatar: occupied
      ? {
          emoji: player?.data?.avatarSnapshot?.emoji ?? player?.data?.emoji ?? "",
          color: player?.data?.avatarSnapshot?.color ?? player?.data?.color ?? "",
        }
      : null,
  };
};

export const getLobbyHostData = (match = {}) => {
  const config = getLobbyConfig(match);
  if (!config) return null;
  const host = listMatchSeats(match).find(
    (player) => String(player.id) === String(config.hostSeatId)
  );
  return host?.data?.lobby ?? null;
};

// The one place that decides what a lobby is right now. Server routes and the
// lobby screen both read lobbies through this, so they can never disagree.
export const resolveLobbyState = (match = {}, { now = new Date() } = {}) => {
  const matchID = match?.matchID ?? null;
  const config = getLobbyConfig(match);
  const closed = (reason) => ({
    status: LOBBY_STATUS.CLOSED,
    matchID,
    reason,
    error: LOBBY_CLOSED_MESSAGE,
    visibility: config?.visibility ?? LOBBY_VISIBILITY.PRIVATE,
    hostSeatId: config?.hostSeatId ?? null,
    seats: config ? listMatchSeats(match).map((p) => toSeat(p, String(config.hostSeatId))) : [],
    openSeatIds: [],
  });

  if (!config || config.hostSeatId == null) return closed("not-a-lobby");

  const hostSeatId = String(config.hostSeatId);
  const seats = listMatchSeats(match).map((player) => toSeat(player, hostSeatId));
  const hostSeat = seats.find((seat) => seat.id === hostSeatId);
  const hostData = getLobbyHostData(match) ?? {};
  const startedAt = hostData.startedAt ?? null;
  const base = {
    matchID,
    visibility: config.visibility,
    hostSeatId,
    hostAccountId: config.hostAccountId ?? null,
    modeId: getLobbySetupData(match)?.modeId ?? null,
    boardSourceId: getLobbySetupData(match)?.boardSourceId ?? null,
    createdAt: config.createdAt ?? null,
    startedAt,
    seats,
    openSeatIds: seats.filter((seat) => !seat.occupied).map((seat) => seat.id),
  };

  // A started lobby is a game: it stays a game even if someone leaves later.
  if (startedAt) {
    return { ...base, status: match?.gameover ? LOBBY_STATUS.CLOSED : LOBBY_STATUS.STARTED, reason: match?.gameover ? "finished" : undefined };
  }
  if (!hostSeat?.occupied) return closed("host-left");

  const lastSeenMs = toTimeMs(hostData.seenAt) ?? toTimeMs(config.createdAt);
  const nowMs = toTimeMs(now) ?? Date.now();
  if (lastSeenMs == null || nowMs - lastSeenMs >= LOBBY_HOST_TIMEOUT_MS) {
    return closed("host-timeout");
  }

  const status = base.openSeatIds.length === 0 ? LOBBY_STATUS.FULL : LOBBY_STATUS.OPEN;
  return { ...base, status, hostSeenAt: hostData.seenAt ?? config.createdAt ?? null };
};

// What the given account may do in this lobby. Pure, so the screen and the
// routes ask the same question.
export const resolveLobbyRole = (lobbyState, accountId) => {
  if (!lobbyState || !accountId) return { seat: null, isHost: false };
  const seat =
    lobbyState.seats?.find((candidate) => candidate.occupied && candidate.accountId === accountId) ??
    null;
  return { seat, isHost: Boolean(seat?.isHost) };
};

export const canStartLobby = (lobbyState) => lobbyState?.status === LOBBY_STATUS.FULL;

// Public lists: only public lobbies whose host is still on the page are
// joinable; started public lobbies are listed as live games to spectate.
export const classifyListedLobby = (match, { now = new Date() } = {}) => {
  if (!isLobbyMatch(match)) return null;
  const state = resolveLobbyState(match, { now });
  if (state.visibility !== LOBBY_VISIBILITY.PUBLIC) return null;
  if (state.status === LOBBY_STATUS.STARTED) return { kind: "live", state };
  if (state.status !== LOBBY_STATUS.OPEN) return null;
  const seenMs = toTimeMs(state.hostSeenAt);
  const nowMs = toTimeMs(now) ?? Date.now();
  if (seenMs == null || nowMs - seenMs >= LOBBY_LISTING_HOST_WINDOW_MS) return null;
  return { kind: "open", state };
};
