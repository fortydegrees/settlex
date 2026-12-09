import { isLiveSeatOccupied } from "../../../../lib/shared/playerIdentity.js";

import { readBrowserStorage, removeBrowserStorage } from "../../../../lib/client/browserStorage.js";
import { clearLastActiveMatch, getCredentialsStorageKey, readLastActiveMatch } from "../session/activeMatchStorage.js";

const playersOf = (match = {}) =>
  (Array.isArray(match?.players)
    ? match.players
    : Object.values(match?.players ?? {}))
    .filter(Boolean);

export function isInterruptedCredentialedDuel({
  match,
  playerID,
  credentials,
} = {}) {
  if (!credentials || playerID == null || playerID === "") return false;

  const matchKind =
    match?.metadata?.setupData?.matchKind ?? match?.setupData?.matchKind;
  if (matchKind === "friend_challenge" || matchKind === "bot_game") {
    return false;
  }

  const players = playersOf(match);
  if (players.length !== 2) return false;

  const currentSeat = players.find(
    (player) => String(player?.id) === String(playerID)
  );
  if (!isLiveSeatOccupied(currentSeat)) return false;

  return players.some((player) => !isLiveSeatOccupied(player));
}

export async function recoverInterruptedDuel({ seat, request, isCurrent = () => true }) {
  const check = async (checkOnly) => {
    const result = await request(checkOnly);
    if (result?.matchID !== seat.matchID || result.playerID !== String(seat.playerID) ||
        !["released", "filled", "waiting"].includes(result.status)) {
      throw new Error("Couldn’t confirm whether you left the duel.");
    }
    return isCurrent() ? result.status : null;
  };
  try {
    return await check(false);
  } catch (error) {
    if (error?.status >= 400 && error.status < 500 && error.status !== 408 && error.status !== 429) throw error;
    // A lost response can follow a committed leave. Read under the same match
    // lock before offering a retry or acting on the destination the user chose.
    return isCurrent() ? check(true) : null;
  }
}

export function clearReleasedDuel(storage, { matchID, playerID, credentials }) {
  const key = getCredentialsStorageKey({ matchID, playerID });
  const stored = readBrowserStorage(storage, key);
  if (stored && stored !== credentials) return;
  removeBrowserStorage(storage, key);
  const active = readLastActiveMatch(storage);
  if (active?.matchID === matchID && active.playerID === String(playerID)) {
    clearLastActiveMatch(storage);
  }
}
