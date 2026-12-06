import { requestLobbyJson } from "./lobbyRequests";

const isGone = (error) => error?.code === "LOBBY_NOT_FOUND" || error?.code === "LOBBY_CLOSED";

export async function confirmLobbyDeparture({ lobbyId, action, accountId, request = requestLobbyJson }) {
  const path = `/api/lobbies/${encodeURIComponent(lobbyId)}`;
  try {
    await request(`${path}/${action}`, { method: "POST", body: { accountId }, keepalive: true });
    return { status: "done" };
  } catch (error) {
    if (isGone(error)) return { status: "done" };
    if (error?.code === "ACCOUNT_CHANGED") return { status: "error", message: error.message };

    try {
      const lobby = await request(path, { accountId });
      if (lobby.status === "closed" || (accountId && action === "leave" && !lobby.viewer.seated)) return { status: "done" };
      if (lobby.status === "started" && lobby.viewer.seated) return { status: "started" };
    } catch (refreshError) {
      if (isGone(refreshError)) return { status: "done" };
      if (refreshError?.code === "ACCOUNT_CHANGED") return { status: "error", message: refreshError.message };
    }
    return { status: "error", message: error?.message };
  }
}

// The request and its result outlive the room's route.
let current = null;
const listeners = new Set();
export const getLobbyDeparture = () => current;
export function subscribeLobbyDeparture(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function publish(next) {
  current = next;
  for (const listener of listeners) listener();
}

export function dismissLobbyDeparture() {
  publish(null);
}

export function departLobby({ lobbyId, action, accountId }) {
  if (current?.status === "pending" && current.lobbyId === lobbyId) return;
  const pending = { lobbyId, action, accountId, status: "pending" };
  publish(pending);
  void confirmLobbyDeparture(pending).then((result) => {
    if (current === pending) publish(result.status === "done" ? null : { ...pending, ...result });
  });
}
