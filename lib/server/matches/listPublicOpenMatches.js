import { getPool } from "../db/getPool.js";
import {
  GAME_NAME,
  assertOk,
  getGameServerBaseUrl,
} from "./joinMatchForAccount.js";
import { getMatchSetupData, isFriendChallengeMatch } from "./matchSetupData.js";
import { isBotMatch } from "./botMatch.js";
import { isLiveSeatOccupied } from "../../shared/playerIdentity.js";

const getMatchPlayers = (match = {}) => {
  const rawPlayers = match?.players;
  const players = Array.isArray(rawPlayers) ? rawPlayers : Object.values(rawPlayers ?? {});
  return players.filter(Boolean).sort((a, b) => (a?.id ?? 0) - (b?.id ?? 0));
};

const isFullMatch = (match = {}) => {
  const players = getMatchPlayers(match);
  return players.length > 0 && players.every(isLiveSeatOccupied);
};

const isModeMatch = (match = {}, modeId) =>
  !modeId || getMatchSetupData(match)?.modeId === modeId;

export const listPublicOpenMatches = async ({
  fetchImpl = fetch,
  baseUrl,
  modeId,
  registeredOnly = false,
  pool,
} = {}) => {
  const response = await fetchImpl(`${getGameServerBaseUrl(baseUrl)}/games/${GAME_NAME}`, {
    method: "GET",
  }).then(assertOk);

  const matches = Array.isArray(response?.matches) ? response.matches : [];
  const openMatches = matches.filter(
    (match) =>
      !match.gameover &&
      !isFriendChallengeMatch(match) &&
      !isBotMatch(match) &&
      !isFullMatch(match) &&
      isModeMatch(match, modeId)
  );
  if (!registeredOnly || !openMatches.length) return openMatches;

  const { rows } = await (pool ?? getPool()).query(
    "SELECT match_id FROM public_matchmaking_matches WHERE match_id = ANY($1::text[])",
    [openMatches.map(({ matchID }) => matchID)],
  );
  const registered = new Set(rows.map(({ match_id }) => match_id));
  return openMatches.filter(({ matchID }) => registered.has(matchID));
};
