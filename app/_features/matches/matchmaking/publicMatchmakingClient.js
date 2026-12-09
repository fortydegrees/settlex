const buildRequest = ({ method, modeId, requestId, requestedCredentials, accountId }) => ({
  route: "/api/matches/matchmake",
  init: {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(accountId && { "X-SettleHex-Account": accountId }),
    },
    ...(method === "DELETE" && { keepalive: true, signal: AbortSignal.timeout(15_000) }),
    body: JSON.stringify({ modeId, requestId, requestedCredentials }),
  },
});

export const buildStartPublicMatchmakingRequest = (identity) =>
  buildRequest({ method: "POST", ...identity });

export const buildCancelPublicMatchmakingRequest = (identity) =>
  buildRequest({ method: "DELETE", ...identity });
