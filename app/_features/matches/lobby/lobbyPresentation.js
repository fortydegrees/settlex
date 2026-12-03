import { BOARD_SOURCE_IDS } from "../../../../lib/shared/gameModes.js";
import { LOBBY_STATUS, LOBBY_VISIBILITY } from "../../../../lib/shared/matchLobby.js";

export const LOBBY_BOARD_CHOICES = Object.freeze([
  { value: BOARD_SOURCE_IDS.DUEL_FAIR_OFFICIAL_V1, label: "Classic", description: "Balanced boards on the classic island." },
  { value: BOARD_SOURCE_IDS.DUEL_FAIR_FREEFORM_V1, label: "Freeform", description: "Balanced boards with freeform coastlines." },
]);

export const describeLobbyBoard = (boardSourceId) =>
  LOBBY_BOARD_CHOICES.find((choice) => choice.value === boardSourceId)?.label ?? "Standard";

export const describeLobbyVisibility = (visibility) =>
  visibility === LOBBY_VISIBILITY.PUBLIC ? "Public" : "Private";

// Which screen a viewer sees. `seat` is the viewer's own seat (credentials in
// hand), so a guest who refreshed still counts as seated.
export function resolveLobbyView({ lobbyState, seatedPlayerID }) {
  if (!lobbyState || lobbyState.status === LOBBY_STATUS.CLOSED) return "closed";
  const seat = seatedPlayerID != null && seatedPlayerID !== ""
    ? lobbyState.seats.find((candidate) => candidate.id === String(seatedPlayerID) && candidate.occupied)
    : null;
  if (lobbyState.status === LOBBY_STATUS.STARTED) return seat ? "playing" : "spectating";
  if (!seat) return "visitor";
  return seat.isHost ? "host" : "guest";
}

export function describeLobbyStatus({ view, lobbyState }) {
  const hostName = lobbyState?.seats?.find((seat) => seat.isHost)?.name ?? "the host";
  const full = lobbyState?.status === LOBBY_STATUS.FULL;
  switch (view) {
    case "host":
      return full ? "Everyone's here. Start when you're ready." : "Share the link. Your friend's seat is waiting.";
    case "guest":
      return `You're in. Waiting for ${hostName} to start.`;
    case "visitor":
      return full ? "This lobby is full." : `${hostName} invited you to a 1v1 game.`;
    default:
      return "The host left or the lobby timed out.";
  }
}
