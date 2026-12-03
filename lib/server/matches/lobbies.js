import { BOARD_SOURCE_IDS, resolveGameMode } from "../../shared/gameModes.js";
import {
  LOBBY_STATUS,
  LOBBY_VISIBILITY,
  buildLobbySetupData,
  classifyListedLobby,
  getLobbyHostData,
  listMatchSeats,
  resolveLobbyRole,
  resolveLobbyState,
} from "../../shared/matchLobby.js";
import { createMatchForAccount } from "./createMatchForAccount.js";
import { getLiveMatch } from "./getLiveMatch.js";
import { GAME_NAME, assertOk, getGameServerBaseUrl, joinMatchForAccount } from "./joinMatchForAccount.js";
import { leaveMatchForAccount } from "./leaveMatchForAccount.js";
import { invalidMatchRequest } from "./matchRequest.js";
import { updateMatchPlayerData } from "./updateMatchPlayerData.js";

// Options a host may choose. Kept to what the duel ruleset supports today;
// timers are fixed server policy (server/stagePolicy.js), not a lobby option.
export const LOBBY_BOARD_OPTIONS = Object.freeze([
  BOARD_SOURCE_IDS.DUEL_FAIR_OFFICIAL_V1,
  BOARD_SOURCE_IDS.DUEL_FAIR_FREEFORM_V1,
]);
export const LOBBY_MODE_OPTIONS = Object.freeze(["duel"]);

const lobbyError = (message, status, code) =>
  Object.assign(new Error(message), { status, ...(code ? { code } : {}) });

export const readLobbyCreateOptions = (payload = {}) => {
  const allowed = new Set(["visibility", "modeId", "boardSourceId"]);
  const unknown = Object.keys(payload ?? {}).filter((key) => !allowed.has(key));
  if (unknown.length) throw invalidMatchRequest("Unsupported lobby options.");

  const visibility = payload.visibility ?? LOBBY_VISIBILITY.PRIVATE;
  if (!Object.values(LOBBY_VISIBILITY).includes(visibility)) {
    throw invalidMatchRequest("Invalid lobby visibility.");
  }
  const modeId = payload.modeId ?? "duel";
  if (!LOBBY_MODE_OPTIONS.includes(modeId)) throw invalidMatchRequest("Invalid game mode.");
  const mode = resolveGameMode(modeId);
  const boardSourceId = payload.boardSourceId ?? mode.boardSourceId;
  if (!LOBBY_BOARD_OPTIONS.includes(boardSourceId)) throw invalidMatchRequest("Invalid board.");
  return { visibility, mode, boardSourceId };
};

export const createLobbyForAccount = async ({
  account,
  options,
  pickHostSeat,
  now = new Date(),
  createMatchForAccount: createMatch = createMatchForAccount,
} = {}) => {
  const { visibility, mode, boardSourceId } = readLobbyCreateOptions(options);
  const hostSeatId = String(pickHostSeat(mode.numPlayers));
  const created = await createMatch({
    account,
    numPlayers: mode.numPlayers,
    creatorSeatId: hostSeatId,
    // Private lobbies never appear in boardgame.io's public listing.
    unlisted: visibility === LOBBY_VISIBILITY.PRIVATE,
    setupData: buildLobbySetupData({
      mode,
      boardSourceId,
      visibility,
      hostAccountId: account.id,
      hostSeatId,
      nowIso: now.toISOString(),
    }),
  });
  return { ...created, lobbyUrl: `/g/${created.matchID}` };
};

const loadLobby = async ({ getLiveMatch: load, matchID, now }) => {
  let match;
  try {
    match = await load({ matchID });
  } catch (error) {
    if (error?.status === 404) throw lobbyError("This lobby has closed.", 410, "LOBBY_CLOSED");
    throw error;
  }
  return { match, state: resolveLobbyState({ ...match, matchID }, { now }) };
};

export const joinLobbyForAccount = async ({
  account,
  matchID,
  now = new Date(),
  getLiveMatch: load = getLiveMatch,
  joinMatchForAccount: join = joinMatchForAccount,
  beforeJoin = async () => null,
  afterJoin = async () => {},
  onJoinFailed = async () => {},
} = {}) => {
  const { match, state } = await loadLobby({ getLiveMatch: load, matchID, now });
  if (state.status === LOBBY_STATUS.CLOSED) {
    throw lobbyError("This lobby has closed.", 410, "LOBBY_CLOSED");
  }
  const { seat } = resolveLobbyRole(state, account.id);
  if (seat) throw lobbyError("You are already in this lobby.", 409, "ACCOUNT_ALREADY_SEATED");
  if (state.status === LOBBY_STATUS.STARTED) {
    throw lobbyError("This game has already started.", 409, "LOBBY_STARTED");
  }
  const playerID = state.openSeatIds[0];
  if (playerID == null) throw lobbyError("This lobby is full.", 409, "LOBBY_FULL");

  const reservation = await beforeJoin({ liveMatch: match, playerID });
  let joined;
  try {
    joined = await join({ account, matchID, playerID });
  } catch (error) {
    await onJoinFailed({ reservation, playerID, error });
    throw error;
  }
  await afterJoin({ reservation });
  return { matchID, playerID, playerCredentials: joined?.playerCredentials };
};

const requireSeatedRole = (state, account, playerID) => {
  const { seat, isHost } = resolveLobbyRole(state, account.id);
  if (!seat || seat.id !== String(playerID)) {
    throw lobbyError("You are not seated in this lobby.", 403, "NOT_SEATED");
  }
  return { seat, isHost };
};

export const leaveLobbyForAccount = async ({
  account,
  matchID,
  playerID,
  credentials,
  now = new Date(),
  getLiveMatch: load = getLiveMatch,
  leaveMatchForAccount: leave = leaveMatchForAccount,
} = {}) => {
  const { state } = await loadLobby({ getLiveMatch: load, matchID, now });
  if (state.status === LOBBY_STATUS.STARTED) {
    throw lobbyError("The game has started. Resign from the game instead.", 409, "LOBBY_STARTED");
  }
  const { isHost } = requireSeatedRole(state, account, playerID);
  await leave({ account, matchID, playerID: String(playerID), credentials });
  // A lobby without its host is closed; resolveLobbyState reports it so to
  // everyone still in the room, and their own leave empties the match.
  return { matchID, playerID: String(playerID), left: true, closedLobby: isHost };
};

const writeHostLobbyData = async ({ match, state, patch, credentials, update, matchID }) => {
  const host = listMatchSeats(match).find((player) => String(player.id) === state.hostSeatId);
  await update({
    matchID,
    playerID: state.hostSeatId,
    credentials,
    data: { ...(host?.data ?? {}), lobby: { ...(getLobbyHostData(match) ?? {}), ...patch } },
  });
};

export const startLobbyForAccount = async ({
  account,
  matchID,
  playerID,
  credentials,
  now = new Date(),
  getLiveMatch: load = getLiveMatch,
  updateMatchPlayerData: update = updateMatchPlayerData,
} = {}) => {
  const { match, state } = await loadLobby({ getLiveMatch: load, matchID, now });
  if (state.status === LOBBY_STATUS.STARTED) return { matchID, started: true, startedAt: state.startedAt };
  if (state.status === LOBBY_STATUS.CLOSED) throw lobbyError("This lobby has closed.", 410, "LOBBY_CLOSED");
  const { isHost } = requireSeatedRole(state, account, playerID);
  if (!isHost) throw lobbyError("Only the host can start the game.", 403, "NOT_HOST");
  if (state.status !== LOBBY_STATUS.FULL) {
    throw lobbyError("Every seat must be filled before the game starts.", 409, "LOBBY_NOT_FULL");
  }
  const startedAt = now.toISOString();
  await writeHostLobbyData({ match, state, patch: { startedAt, seenAt: startedAt }, credentials, update, matchID });
  return { matchID, started: true, startedAt };
};

export const touchLobbyHostForAccount = async ({
  account,
  matchID,
  playerID,
  credentials,
  now = new Date(),
  getLiveMatch: load = getLiveMatch,
  updateMatchPlayerData: update = updateMatchPlayerData,
} = {}) => {
  const { match, state } = await loadLobby({ getLiveMatch: load, matchID, now });
  if (state.status === LOBBY_STATUS.CLOSED || state.status === LOBBY_STATUS.STARTED) {
    return { matchID, status: state.status };
  }
  const { isHost } = requireSeatedRole(state, account, playerID);
  if (!isHost) return { matchID, status: state.status };
  await writeHostLobbyData({ match, state, patch: { seenAt: now.toISOString() }, credentials, update, matchID });
  return { matchID, status: state.status };
};

const toListing = ({ state }) => ({
  matchID: state.matchID,
  modeId: state.modeId,
  boardSourceId: state.boardSourceId,
  createdAt: state.createdAt,
  startedAt: state.startedAt ?? null,
  seats: state.seats.map(({ id, occupied, isHost, name, avatar }) => ({ id, occupied, isHost, name, avatar })),
  openSeatCount: state.openSeatIds.length,
});

export const listLiveMatches = async ({ fetchImpl = fetch, baseUrl } = {}) => {
  const response = await fetchImpl(`${getGameServerBaseUrl(baseUrl)}/games/${GAME_NAME}`, {
    method: "GET",
  }).then(assertOk);
  return Array.isArray(response?.matches) ? response.matches : [];
};

export const listPublicLobbies = async ({
  now = new Date(),
  listMatches = listLiveMatches,
} = {}) => {
  const open = [];
  const live = [];
  for (const match of await listMatches()) {
    if (match?.gameover) continue;
    const listed = classifyListedLobby(match, { now });
    if (!listed) continue;
    (listed.kind === "open" ? open : live).push(toListing(listed));
  }
  const newestFirst = (key) => (a, b) => String(b[key] ?? "").localeCompare(String(a[key] ?? ""));
  return { open: open.sort(newestFirst("createdAt")), live: live.sort(newestFirst("startedAt")) };
};
