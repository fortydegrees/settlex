import { requirePlayerID } from "./matchRequest.js";
import { assertOk, getLobbyMatchUrl } from "./joinMatchForAccount.js";

export const leaveMatchForAccount = async ({
  fetchImpl = fetch,
  baseUrl,
  matchID,
  playerID,
  credentials,
  account,
} = {}) => {
  if (!account?.id) {
    throw new Error("A current account is required to leave a match");
  }

  const seat = requirePlayerID(playerID);
  if (!credentials) throw new Error("credentials are required");

  const response = await fetchImpl(
    `${getLobbyMatchUrl(matchID, baseUrl)}/leave`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        playerID: seat,
        credentials,
      }),
    }
  );

  await assertOk(response);

  return {
    matchID,
    playerID: seat,
    left: true,
  };
};
