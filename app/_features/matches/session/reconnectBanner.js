import { readBrowserStorage } from "../../../../lib/client/browserStorage.js";
import { isLiveSeatOccupied } from "../../../../lib/shared/playerIdentity.js";
import {
  clearLastActiveMatch,
  getCredentialsStorageKey,
  readLastActiveMatch
} from "./activeMatchStorage";

const readPlayers = (match) => {
  if (Array.isArray(match?.players)) return match.players;
  if (match?.players && typeof match.players === "object") {
    return Object.values(match.players);
  }
  return null;
};

const readSetupData = (match) => match?.metadata?.setupData ?? match?.setupData ?? null;

// Friend invites are gone; one that was never accepted can never start.
const isUnacceptedFriendInvite = (match, players) => {
  if (readSetupData(match)?.matchKind !== "friend_challenge") {
    return false;
  }

  return players.some((player) => player?.id != null && !isLiveSeatOccupied(player));
};

const isResolvedMatch = (match) =>
  Boolean(
    match?.gameover ||
      match?.metadata?.gameover ||
      match?.ctx?.gameover ||
      match?.G?.core?.gameOver ||
      match?.state?.ctx?.gameover ||
      match?.state?.G?.core?.gameOver
  );

export const isSameMatchPath = (pathname, matchID) =>
  pathname === `/g/${matchID}`;

export async function resolveReconnectBannerCandidate({
  pathname,
  storage,
  fetchImpl = fetch
}) {
  const activeMatch = readLastActiveMatch(storage);
  if (!activeMatch) return null;
  if (isSameMatchPath(pathname, activeMatch.matchID)) return null;

  const isStillCurrent = () => {
    const current = readLastActiveMatch(storage);
    return current?.matchID === activeMatch.matchID && current.playerID === activeMatch.playerID;
  };
  const credentialsKey = getCredentialsStorageKey(activeMatch);
  let credentials;
  try {
    credentials = readBrowserStorage(storage, credentialsKey);
  } catch {
    // An unreadable seat may still be recoverable when storage is available.
    return null;
  }
  if (!credentials) {
    clearLastActiveMatch(storage);
    return null;
  }

  let response;
  try {
    // Same-origin Next API route; the game server's lobby API is not
    // publicly exposed.
    response = await fetchImpl(`/api/matches/${activeMatch.matchID}`, {
      cache: "no-store"
    });
  } catch (err) {
    return null;
  }

  if (!response?.ok) {
    if ((response?.status === 404 || response?.status === 410) && isStillCurrent()) {
      clearLastActiveMatch(storage);
    }
    return null;
  }

  let match;
  try {
    match = await response.json();
  } catch (err) {
    return null;
  }

  if (!isStillCurrent() || match?.matchID !== activeMatch.matchID) return null;
  if (isResolvedMatch(match)) {
    clearLastActiveMatch(storage);
    return null;
  }

  const players = readPlayers(match);
  if (!players?.length) return null;

  const savedSeat = players.find(
    (player) => String(player?.id) === activeMatch.playerID
  );
  if (!isLiveSeatOccupied(savedSeat)) {
    clearLastActiveMatch(storage);
    return null;
  }

  if (isUnacceptedFriendInvite(match, players)) {
    clearLastActiveMatch(storage);
    return null;
  }

  return {
    matchID: activeMatch.matchID,
    playerID: activeMatch.playerID,
    playerName: activeMatch.playerName,
    href: `/g/${activeMatch.matchID}`
  };
}
