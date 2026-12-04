export const requestLobbyJson = async (route, { method = "GET", body, keepalive, accountId } = {}) => {
  const response = await fetch(route, {
    method,
    cache: "no-store",
    keepalive,
    signal: AbortSignal.timeout(15_000),
    headers: {
      ...(accountId ? { "X-SettleHex-Account": accountId } : {}),
      ...(method === "GET" ? {} : { "Content-Type": "application/json" }),
    },
    ...(method === "GET" ? {} : { body: JSON.stringify(body ?? {}) }),
  });
  const details = await response.json().catch(() => null);
  if (!response.ok) {
    throw Object.assign(new Error(details?.error || `HTTP ${response.status}`), {
      status: response.status,
      code: details?.code,
    });
  }
  return details;
};
