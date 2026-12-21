export const exitToHome = { id: "home", href: "/" };

// The original seat and room come from the match route. Changing the point
// of view in a replay must never make the viewer a player.
export function getPostgameAction({ returnMatchID, livePlayerID, isPublicMatchmaking, botMatch }) {
  const hasLiveSeat = livePlayerID != null && livePlayerID !== "";
  if (returnMatchID) {
    return {
      id: "room",
      label: hasLiveSeat ? "Play again" : "Return to lobby",
      title: hasLiveSeat ? "Return to your lobby" : undefined,
      pending: "Returning…",
    };
  }
  if (!hasLiveSeat) return null;
  if (isPublicMatchmaking) {
    return { id: "ranked", label: "Play again", title: "Find another ranked 1v1", href: "/?playOnline=1" };
  }
  if (botMatch) return { id: "bot", label: "Play again", title: "Choose a bot", href: "/?chooseBot=1" };
  return null;
}

export async function resolvePostgameDestination(choice, returnMatchID, request = fetch) {
  if (choice.id !== "room") return choice.href;
  if (!returnMatchID) throw new Error("This lobby is no longer available.");
  const failure = "Couldn’t return to the lobby. Try again.";
  let response, body;
  try {
    response = await request(`/api/matches/${encodeURIComponent(returnMatchID)}/return-to-lobby`, {
      method: "POST", signal: AbortSignal.timeout(15_000),
    });
    body = await response.json();
  } catch {
    throw new Error(failure);
  }
  if (!response.ok) throw new Error(body?.error || failure);
  if (!body?.lobbyId) throw new Error("This lobby is no longer available.");
  return `/lobby/${encodeURIComponent(body.lobbyId)}`;
}
