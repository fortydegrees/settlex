import { getMatchSetupData } from "../../../../lib/server/matches/matchSetupData.js";
import { sanitizeDisplayName } from "../../../../lib/shared/playerIdentity.js";

export function resolveMatchRoomIdentity({ match, playerID, credentials, clientMode, isEndedInvite }) {
  const ranked = getMatchSetupData(match)?.matchKind === "public";
  const hasSeat = Boolean(credentials && playerID != null && playerID !== "");
  const seat = hasSeat
    ? match?.players?.find(player => String(player?.id) === String(playerID))
    : null;
  const seatName = sanitizeDisplayName(seat?.name);
  const showsJoinName = clientMode === "room" && !isEndedInvite && !ranked;
  return { ranked, seatName, needsProfile: showsJoinName || (hasSeat && !seatName) };
}

// This read supplies a label or reconnect fallback only. Joining always checks
// the current account again, even if this request is still in flight.
export function startRoomProfileLookup({ loadAccount, onResult }) {
  let active = true;
  const unavailable = () => {
    if (active) onResult({ status: "unavailable" });
  };
  loadAccount().then(response => {
    if (!active) return;
    if (response?.account === null) return onResult({ status: "ready", name: "" });
    const name = response?.account?.currentUsername;
    if (typeof name !== "string" || !name.trim()) return unavailable();
    onResult({ status: "ready", name });
  }, unavailable);
  return () => { active = false; };
}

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
  spectatorMode = false,
  openSeats = [],
  playerID = "",
} = {}) {
  if (spectatorMode || credentials) return playerID;
  if (openSeats.length === 0) return playerID;

  const openSeatIds = new Set(openSeats.map((seat) => String(seat.id)));
  const current = String(playerID || "");
  return current && openSeatIds.has(current)
    ? current
    : String(openSeats[0].id);
}
