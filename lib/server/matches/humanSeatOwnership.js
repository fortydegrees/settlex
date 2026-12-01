import { isLiveSeatOccupied } from "../../shared/playerIdentity.js";

const playersOf = (match) => {
  const players = match?.players;
  return (Array.isArray(players) ? players : Object.values(players ?? {}))
    .filter(Boolean);
};

export function findHumanSeatForAccount({ match, accountId } = {}) {
  if (!accountId) return null;

  return (
    playersOf(match).find(
      (player) =>
        isLiveSeatOccupied(player) &&
        player?.data?.participantType === "human" &&
        player?.data?.accountId === accountId
    ) ?? null
  );
}
