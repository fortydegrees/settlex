import { requirePlayerID } from "./matchRequest.js";
import { assertOk, getLobbyMatchUrl } from "./joinMatchForAccount.js";

// boardgame.io's lobby `update` route replaces a seat's `data` wholesale and
// checks the seat's credentials, so callers pass the complete next object.
export const updateMatchPlayerData = async ({
  fetchImpl = fetch,
  baseUrl,
  matchID,
  playerID,
  credentials,
  data,
} = {}) => {
  const seat = requirePlayerID(playerID);
  if (!credentials) throw Object.assign(new Error("credentials are required"), { status: 400 });

  const response = await fetchImpl(`${getLobbyMatchUrl(matchID, baseUrl)}/update`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ playerID: seat, credentials, data }),
  });
  await assertOk(response);
  return { matchID, playerID: seat };
};
