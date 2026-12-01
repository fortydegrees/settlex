export function createMatchRoomRefresh({ loadMatch, onMatch, onLoading, onError }) {
  let activeRequest = null;
  const cancel = () => activeRequest?.abort();
  async function refresh() {
    cancel();
    const request = new AbortController();
    activeRequest = request;
    onLoading(true);
    try {
      const match = await loadMatch(request.signal);
      if (request.signal.aborted) return;
      if (!match?.matchID || !match.players) throw new Error("Match details unavailable.");
      onMatch(match);
      onError("");
    } catch (error) {
      if (request.signal.aborted) return;
      if (error?.status === 404 || error?.status === 410) onMatch(null);
      onError(error?.message || "Failed to load match.");
    } finally {
      if (!request.signal.aborted) {
        activeRequest = null;
        onLoading(false);
      }
    }
  }
  return { refresh, cancel };
}

export function resolveLiveMatchClientMode({
  interruptedDuel = false,
  credentials = null,
  playerID = "",
  isSpectating = false,
} = {}) {
  if (interruptedDuel) return "interrupted";
  if (credentials && playerID) return "player";
  if (isSpectating) return "spectator";
  return "room";
}

export function resolveOpenSeatSelection({
  credentials = null,
  pendingChallengeState = null,
  spectatorMode = false,
  openSeats = [],
  playerID = "",
} = {}) {
  if (pendingChallengeState || spectatorMode || credentials) return playerID;
  if (openSeats.length === 0) return playerID;

  const openSeatIds = new Set(openSeats.map((seat) => String(seat.id)));
  const current = String(playerID || "");
  return current && openSeatIds.has(current)
    ? current
    : String(openSeats[0].id);
}

export function buildInterruptedDuelLeavePayload({
  matchID,
  playerID,
  credentials,
}) {
  return {
    matchID,
    playerID,
    credentials,
    intent: "matchmaking_cancel",
  };
}

export function resolveInterruptedDuelLeaveFailure(error) {
  if (error?.code === "MATCH_FOUND") {
    return { refreshMatch: true, message: "" };
  }

  return {
    refreshMatch: false,
    message: error?.message || "Failed to leave the interrupted duel.",
  };
}
