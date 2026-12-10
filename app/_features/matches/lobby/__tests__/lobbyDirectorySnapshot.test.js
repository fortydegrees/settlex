import { describe, expect, it, vi } from "vitest";

async function freshCache() {
  vi.resetModules();
  return import("../lobbyDirectorySnapshot");
}

describe("returning to the lobby directory", () => {
  it("distinguishes a cold tab from a confirmed empty directory", async () => {
    const cache = await freshCache();
    expect(cache.directoryForReturn("host")).toBeNull();
    const empty = { mine: [], open: [], live: [] };
    cache.rememberDirectory(empty, "host");
    expect(cache.directoryForReturn("host")).toEqual(empty);
  });

  it("keeps other rooms visible and excludes the departing room from a preview", async () => {
    const cache = await freshCache();
    const mine = [{ id: "private" }], open = [{ id: "host" }, { id: "other" }], live = [{ id: "game" }];
    cache.rememberDirectory({ mine, open, live }, "owner");
    expect(cache.directoryForReturn("owner", { id: "private" })).toEqual({ mine: [], open, live });
    expect(cache.directoryForReturn("owner", { id: "host" })).toEqual({ mine, open: [open[1]], live });
    expect(cache.directoryForReturn("owner")).toEqual({ mine, open, live });
    for (const viewer of [null, "another"]) {
      expect(cache.directoryForReturn(viewer)).toEqual({ mine: [], open, live });
    }
  });

  const host = { name: "Fox", emoji: "🦊", color: "orange", isHost: true, seatKey: "secret" };
  const guest = { name: "Bee", emoji: "🐝", color: "yellow", ready: true };
  const room = { id: "duel123", status: "open", visibility: "public", seatCount: 2,
    settings: { victoryPoints: 15 }, preset: "duel", basePreset: "duel" };

  it.each([[host, guest], [guest, host]])("keeps the remaining player's public room visible even on a cold return", async (leaving, staying) => {
    const cache = await freshCache();
    const current = { ...room, seats: [{ ...leaving, isYou: true }, staying] };
    const { open, mine } = cache.directoryForReturn("me", current);
    expect(mine).toEqual([]);
    expect(open).toEqual([{
      id: room.id, seatCount: 2, visibility: "public", settings: room.settings, preset: "duel", basePreset: "duel",
      players: [{ name: staying.name, emoji: staying.emoji, color: staying.color }],
      lobbyUrl: "/lobby/duel123", hostName: staying.name, gameMatchID: null,
    }]);
    cache.rememberDirectory({ mine: [{ id: room.id }], open: [{ id: "first" }, { id: room.id }], live: [] }, "me");
    expect(cache.directoryForReturn("me", current)).toEqual({ mine: [], open: [{ id: "first" }, ...open], live: [] });
  });

  it("drops the room when the last player leaves or the room is private or closed", async () => {
    const cache = await freshCache();
    cache.rememberDirectory({ mine: [room], open: [room], live: [] }, "me");
    for (const state of [{ seats: [{ ...host, isYou: true }] }, { visibility: "private", seats: [host, guest] },
      { status: "closed", seats: [host, guest] }]) {
      expect(cache.directoryForReturn("me", { ...room, ...state })).toEqual({ mine: [], open: [], live: [] });
    }
  });
});
