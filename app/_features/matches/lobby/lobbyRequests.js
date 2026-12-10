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

// If a seat claim loses its reply, the authenticated room can confirm it
// without another write. Keep the original failure if the read is inconclusive.
export async function requestLobbyAdmission(base, action, accountId, request = requestLobbyJson) {
  try {
    return await request(`${base}/${action}`, { method: "POST", accountId });
  } catch (error) {
    if (error.status && error.status < 500) throw error;
    const room = await request(base, { accountId }).catch(() => null);
    if (room?.viewer?.seated) return room;
    throw error;
  }
}
