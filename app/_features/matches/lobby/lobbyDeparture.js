import { describeLobbyFailure, requestLobbyJson } from "./lobbyRequests";

const isGone = (error) => error?.code === "LOBBY_NOT_FOUND" || error?.code === "LOBBY_CLOSED";

export async function confirmLobbyDeparture({ lobbyId, action, accountId, seatKey, request = requestLobbyJson }) {
  const path = `/api/lobbies/${encodeURIComponent(lobbyId)}`;
  try {
    await request(`${path}/${action}`, { method: "POST", body: { accountId, ...(seatKey && { seatKey }) }, keepalive: true });
    return { status: "done" };
  } catch (error) {
    if (isGone(error)) return { status: "done" };
    if (error?.code === "ACCOUNT_CHANGED") return { status: "error", message: error.message };
    const message = describeLobbyFailure(error, "Try again or open the lobby to check your seat.");

    try {
      const lobby = await request(path, { accountId });
      if (lobby.status === "closed") return { status: "done" };
      if (action === "leave") {
        const visit = lobby.seats?.find((seat) => seat.isYou)?.seatKey ?? lobby.viewer.reconnectSeatKey;
        if (accountId && (seatKey ? visit !== seatKey : !lobby.viewer.seated)) return { status: "done" };
        if (seatKey && visit !== seatKey) return { status: "error", message };
      }
      if (lobby.status === "started" && lobby.viewer.seated) return { status: "started" };
    } catch (refreshError) {
      if (isGone(refreshError)) return { status: "done" };
      if (refreshError?.code === "ACCOUNT_CHANGED") return { status: "error", message: refreshError.message };
    }
    return { status: "error", message };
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

export function departLobby({ lobbyId, action, accountId, seatKey }) {
  if (current?.status === "pending" && current.lobbyId === lobbyId && current.seatKey === seatKey &&
      current.accountId === accountId && current.action === action) return;
  const pending = { lobbyId, action, accountId, seatKey, status: "pending" };
  pending.settled = confirmLobbyDeparture(pending).then((result) => {
    if (current === pending) publish(result.status === "done" ? null : { ...pending, ...result });
  });
  publish(pending);
}
