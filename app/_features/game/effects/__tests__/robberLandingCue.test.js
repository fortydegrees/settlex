import { describe, expect, it } from "vitest";
import {
  ROBBER_LAND_CUE,
  ROBBER_LAND_ON_YOU_CUE,
  resolveRobberLandingCue
} from "../robberLandingCue";

// Tile 7 touches nodes 10–15. Player "0" has a settlement on node 10,
// player "1" a city on node 13. Tile 8 touches nobody.
const topology = {
  tiles: [
    { tile: { id: 7, nodes: { N: 10, NE: 11, SE: 12, S: 13, SW: 14, NW: 15 } } },
    { tile: { id: 8, nodes: { N: 20, NE: 21, SE: 22, S: 23, SW: 24, NW: 25 } } }
  ]
};
const core = {
  buildingsByNodeId: {
    10: { ownerId: "0", type: "settlement" },
    13: { ownerId: "1", type: "city" }
  }
};

const cueFor = (overrides) =>
  resolveRobberLandingCue({ core, topology, tileId: 7, ...overrides });

describe("robber landing cue", () => {
  it("adds the misfortune glyph when an opponent blocks your settlement", () => {
    expect(cueFor({ viewerPlayerId: "0", actorId: "1" })).toBe(ROBBER_LAND_ON_YOU_CUE);
  });

  it("adds the misfortune glyph when an opponent blocks your city", () => {
    expect(cueFor({ viewerPlayerId: "1", actorId: "0" })).toBe(ROBBER_LAND_ON_YOU_CUE);
  });

  it("plays the plain thud on a tile you have nothing on", () => {
    expect(cueFor({ tileId: 8, viewerPlayerId: "0", actorId: "1" })).toBe(ROBBER_LAND_CUE);
  });

  it("plays the plain thud for spectators", () => {
    expect(cueFor({ viewerPlayerId: null, actorId: "1" })).toBe(ROBBER_LAND_CUE);
  });

  it("plays the plain thud for the mover blocking only their opponent", () => {
    expect(cueFor({ tileId: 7, viewerPlayerId: "0", actorId: "0", core: {
      buildingsByNodeId: { 13: { ownerId: "1", type: "city" } }
    } })).toBe(ROBBER_LAND_CUE);
  });

  it("plays the plain thud when you block your own building", () => {
    expect(cueFor({ viewerPlayerId: "0", actorId: "0" })).toBe(ROBBER_LAND_CUE);
  });

  it("falls back to the plain thud when board data is missing", () => {
    expect(resolveRobberLandingCue({ tileId: 7, viewerPlayerId: "0", actorId: "1" }))
      .toBe(ROBBER_LAND_CUE);
  });
});
