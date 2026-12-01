import {
  assertOk,
  getLobbyMatchUrl,
} from "./joinMatchForAccount.js";

export const getLiveMatch = async ({
  fetchImpl = fetch,
  baseUrl,
  matchID,
} = {}) => {
  return fetchImpl(getLobbyMatchUrl(matchID, baseUrl), {
    method: "GET",
  }).then(assertOk);
};
