import { startLobbyForAccount } from "../../../../../lib/server/matches/lobbies.js";
import { createLobbySeatRoute } from "../seatAction.js";

export const createLobbyStartRoute = ({ startLobbyForAccount: start = startLobbyForAccount, ...deps } = {}) =>
  createLobbySeatRoute({ ...deps, action: start, fallbackError: "Failed to start the game" });

export const POST = createLobbyStartRoute();
