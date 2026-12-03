import { leaveLobbyForAccount } from "../../../../../lib/server/matches/lobbies.js";
import { clearMatchCredentialCookie } from "../../../../../lib/server/session/matchCredentialCookie.js";
import { createLobbySeatRoute } from "../seatAction.js";

export const createLobbyLeaveRoute = ({ leaveLobbyForAccount: leave = leaveLobbyForAccount, ...deps } = {}) =>
  createLobbySeatRoute({
    ...deps,
    action: leave,
    fallbackError: "Failed to leave the lobby",
    onResult: (response, { matchID, playerID }) => clearMatchCredentialCookie(response, { matchID, playerID }),
  });

export const POST = createLobbyLeaveRoute();
