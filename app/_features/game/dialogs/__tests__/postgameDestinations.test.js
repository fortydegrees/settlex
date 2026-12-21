import { describe, expect, it, vi } from "vitest";
import { exitToHome, getPostgameAction, resolvePostgameDestination } from "../postgameDestinations";

describe("postgame destinations", () => {
  it("only offers another game to a participant in a known mode", async () => {
    const ranked = getPostgameAction({ livePlayerID: "0", isPublicMatchmaking: true });
    const bot = getPostgameAction({ livePlayerID: 0, botMatch: true });
    const room = getPostgameAction({ livePlayerID: "0", returnMatchID: "original" });
    expect(ranked).toMatchObject({ id: "ranked", label: "Play again" });
    expect(bot).toMatchObject({ id: "bot", label: "Play again" });
    expect(room).toMatchObject({ id: "room", label: "Play again" });
    expect(getPostgameAction({ livePlayerID: "1" })).toBeNull();
    const request = vi.fn();
    expect(await Promise.all([ranked, bot, exitToHome].map(choice => resolvePostgameDestination(choice, null, request))))
      .toEqual(["/?playOnline=1", "/?chooseBot=1", "/"]);
    expect(request).not.toHaveBeenCalled();
  });

  it.each([null, undefined, ""])("does not infer participation from a spectator or replay perspective (%s)", livePlayerID => {
    expect(getPostgameAction({ livePlayerID, isPublicMatchmaking: true, perspectiveId: "1" })).toBeNull();
    expect(getPostgameAction({ livePlayerID, botMatch: true })).toBeNull();
    expect(getPostgameAction({ livePlayerID, returnMatchID: "original", perspectiveId: "0" }))
      .toMatchObject({ id: "room", label: "Return to lobby" });
  });

  it("uses the server's lobby id and never substitutes a public lobby for a failed return", async () => {
    const request = vi.fn().mockResolvedValueOnce(Response.json({ lobbyId: "abc/123" }))
      .mockResolvedValueOnce(Response.json({ lobbyId: null }))
      .mockResolvedValueOnce(Response.json({ error: "Room closed" }, { status: 404 }))
      .mockRejectedValueOnce(new TypeError("Failed to fetch"));
    const go = () => resolvePostgameDestination({ id: "room" }, "old/name", request);
    expect(await go()).toBe("/lobby/abc%2F123");
    expect(request).toHaveBeenCalledWith("/api/matches/old%2Fname/return-to-lobby", expect.objectContaining({ method: "POST" }));
    await expect(go()).rejects.toThrow("no longer available");
    await expect(go()).rejects.toThrow("Room closed");
    await expect(go()).rejects.toThrow("Couldn’t return to the lobby");
  });
});
