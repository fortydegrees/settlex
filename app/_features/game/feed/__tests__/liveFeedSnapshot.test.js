import { describe, expect, it } from "vitest";
import { reuseLiveFeedSnapshot } from "../liveFeedSnapshot";
import { buildGameLogRows } from "../gameLogRows";

const snapshot = {
  entries: [
    { id: 1, type: "roll", actorId: "0", data: { dice: [3, 5] } },
    { id: 2, type: "dev:buy", actorId: "0", data: { cardType: "knight" } },
  ],
  boardTiles: [{ type: "Land", tile: { number: 6, resource: "wood" } }],
  logPlayerMap: { 0: { name: "Anne", color: "red" } },
};

describe("live feed snapshots", () => {
  it("reuses the transcript and artwork inputs on a repeat server update", () => {
    const next = reuseLiveFeedSnapshot(snapshot, structuredClone(snapshot));
    expect(next.entries).toBe(snapshot.entries);
    expect(next.boardTiles).toBe(snapshot.boardTiles);
    expect(next.logPlayerMap).toBe(snapshot.logPlayerMap);
  });

  it("keeps unchanged events when a new event arrives", () => {
    const incoming = structuredClone(snapshot);
    incoming.entries.push({ id: 3, type: "roll", data: { dice: [1, 1] } });
    const next = reuseLiveFeedSnapshot(snapshot, incoming);
    expect(next.entries[0]).toBe(snapshot.entries[0]);
    expect(next.entries[1]).toBe(snapshot.entries[1]);
    expect(next.entries[2]).toEqual(incoming.entries[2]);
  });

  it("drops private card details even when the event ID and transcript length match", () => {
    const incoming = structuredClone(snapshot);
    incoming.entries[1].data = {};
    const next = reuseLiveFeedSnapshot(snapshot, incoming);
    const rows = buildGameLogRows(next.entries, next.logPlayerMap);
    expect(JSON.stringify(rows)).not.toContain("knight");
    expect(next.entries[1]).toEqual(incoming.entries[1]);
  });

  it("reflects corrections, shorter histories, new player labels and tile changes", () => {
    const incoming = structuredClone(snapshot);
    incoming.entries.pop();
    incoming.entries[0].data.dice[0] = 6;
    incoming.logPlayerMap[0].name = "Alex";
    incoming.boardTiles[0].tile.number = 10;
    expect(reuseLiveFeedSnapshot(snapshot, incoming)).toEqual(incoming);
  });
});
