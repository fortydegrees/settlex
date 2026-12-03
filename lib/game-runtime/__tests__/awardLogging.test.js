import { describe, expect, it, vi } from "vitest";
import { CreateGameReducer, InitializeGame } from "boardgame.io/dist/cjs/internal.js";
import { createEmptyState, recomputeLongestRoad, ResourceType } from "@settlehex/game-core";
import { createCatanGame } from "../Game";
import { logAwardChanges } from "../moves/awardLogging";

const makeRoadTopology = (edges) => {
  const edgeNodes = {};
  const nodeEdges = {};
  const nodeIds = [];
  const seenNodes = new Set();

  edges.forEach(([a, b]) => {
    const edgeId = a < b ? `${a},${b}` : `${b},${a}`;
    edgeNodes[edgeId] = [a, b];
    [a, b].forEach((nodeId) => {
      if (!seenNodes.has(nodeId)) {
        seenNodes.add(nodeId);
        nodeIds.push(nodeId);
      }
      nodeEdges[nodeId] = nodeEdges[nodeId] ?? [];
      nodeEdges[nodeId].push(edgeId);
    });
  });

  return {
    tiles: [],
    nodeIds,
    landNodeIds: nodeIds,
    edgeIds: Object.keys(edgeNodes),
    edgeNodes,
    nodeEdges,
    nodeNeighbors: {},
    portsByNodeId: {}
  };
};

describe("award logging", () => {
  it("queues an award loss when a settlement cuts Longest Road and leaves it unclaimed", () => {
    const game = createCatanGame({ includeDebugMoves: false });
    const before = structuredClone(InitializeGame({ game, numPlayers: 2 }));
    before.ctx.phase = "main";
    before.ctx.currentPlayer = "0";
    before.ctx.activePlayers = { "0": "postRoll" };
    const { core } = before.G;
    core.phase = "normal";
    core.turn.currentPlayerId = "0";
    before.G.coreTopology = makeRoadTopology([
      [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [3, 7]
    ]);
    core.roadsByEdgeId = {
      "1,2": "1", "2,3": "1", "3,4": "1", "4,5": "1", "5,6": "1", "3,7": "0"
    };
    core.playerStateById["0"].resources = [
      ResourceType.WOOD, ResourceType.BRICK, ResourceType.SHEEP, ResourceType.WHEAT
    ];
    recomputeLongestRoad(core, before.G.coreTopology);
    expect(core.awards.longestRoadOwnerId).toBe("1");

    const after = CreateGameReducer({ game, isClient: false })(before, {
      type: "MAKE_MOVE",
      payload: { type: "placeSettlement", args: [3], playerID: "0" }
    });

    expect(after.G.core.buildingsByNodeId[3]).toEqual({ ownerId: "0", type: "settlement" });
    expect(after.G.core.awards.longestRoadOwnerId).toBeNull();
    expect(after.plugins.effects.data.queue.filter(({ type }) => type === "awardLost"))
      .toEqual([expect.objectContaining({
        payload: { awardType: "longestRoad", previousOwnerId: "1" }
      })]);
    expect(after.plugins.effects.data.queue.some(({ type }) => type === "awardClaimed")).toBe(false);
  });

  it("logs longest road changes and emits the exact award path", () => {
    const core = createEmptyState(["0", "1"]);
    core.awards.longestRoadOwnerId = "0";
    core.roadsByEdgeId = {
      "1,2": "0",
      "2,3": "0",
      "3,4": "0",
      "4,5": "0",
      "5,6": "0",
      "3,30": "0"
    };
    const G = {
      core,
      coreTopology: makeRoadTopology([
        [1, 2],
        [2, 3],
        [3, 4],
        [4, 5],
        [5, 6],
        [3, 30]
      ]),
      gameLog: [],
      gameLogSeq: 0
    };
    const effects = { awardClaimed: vi.fn() };

    logAwardChanges(
      G,
      { turn: 4 },
      { longestRoadOwnerId: "1", largestArmyOwnerId: null },
      { forced: true },
      effects
    );

    expect(G.gameLog).toEqual([
      expect.objectContaining({
        type: "award:longestRoad",
        actorId: "0",
        data: { previousOwnerId: "1" },
        forced: true
      })
    ]);
    expect(effects.awardClaimed).toHaveBeenCalledWith(
      expect.objectContaining({
        effectId: "award:longest-road:0:turn-4",
        awardType: "longestRoad",
        playerId: "0",
        previousOwnerId: "1",
        roadIds: ["1,2", "2,3", "3,4", "4,5", "5,6"],
        forced: true
      })
    );
  });

  it("logs largest army changes and emits a road-free awardClaimed effect", () => {
    const core = createEmptyState(["0", "1"]);
    core.awards.largestArmyOwnerId = "1";
    const G = {
      core,
      gameLog: [],
      gameLogSeq: 0
    };
    const effects = { awardClaimed: vi.fn() };

    logAwardChanges(
      G,
      { turn: 5 },
      { longestRoadOwnerId: null, largestArmyOwnerId: "0" },
      {},
      effects
    );

    expect(G.gameLog).toEqual([
      expect.objectContaining({
        type: "award:largestArmy",
        actorId: "1",
        data: { previousOwnerId: "0" }
      })
    ]);
    expect(effects.awardClaimed).toHaveBeenCalledWith(
      expect.objectContaining({
        awardType: "largestArmy",
        playerId: "1",
        previousOwnerId: "0",
        roadIds: []
      })
    );
  });
});
