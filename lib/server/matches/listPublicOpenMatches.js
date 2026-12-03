import {
  GAME_NAME,
  assertOk,
  getGameServerBaseUrl,
} from "./joinMatchForAccount.js";
import { getMatchSetupData, isFriendChallengeMatch } from "./friendChallenge.js";
import { isBotMatch } from "./botMatch.js";
import { isLobbyMatch } from "../../shared/matchLobby.js";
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
} = {}) => {
  const response = await fetchImpl(`${getGameServerBaseUrl(baseUrl)}/games/${GAME_NAME}`, {
    method: "GET",
  }).then(assertOk);

  const matches = Array.isArray(response?.matches) ? response.matches : [];
  return matches.filter(
    (match) =>
      !match.gameover &&
      !isFriendChallengeMatch(match) &&
      !isLobbyMatch(match) &&
      !isBotMatch(match) &&
      !isFullMatch(match) &&
      isModeMatch(match, modeId)
  );
};
