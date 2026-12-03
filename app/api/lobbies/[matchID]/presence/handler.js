import { touchLobbyHostForAccount } from "../../../../../lib/server/matches/lobbies.js";
import { createLobbySeatRoute } from "../seatAction.js";

export const createLobbyPresenceRoute = ({ touchLobbyHostForAccount: touch = touchLobbyHostForAccount, ...deps } = {}) =>
  createLobbySeatRoute({ ...deps, action: touch, fallbackError: "Failed to update the lobby" });

export const POST = createLobbyPresenceRoute();
