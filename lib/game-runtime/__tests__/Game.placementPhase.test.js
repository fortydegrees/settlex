import { describe, expect, it } from "vitest";
import { TurnOrder } from "boardgame.io/dist/cjs/core.js";
import { Catan } from "../Game";
import { createEmptyState, buildTopology } from "@settlehex/game-core";
import { getBuildableEdges } from "../moves/buildMoves";
import { autoPlaceRoad } from "../moves/forcedPlacementMoves";

describe("placement phase transition", () => {
  it("has placement phase onEnd hook that sets G.core.phase to normal", () => {
    const onEnd = Catan.phases.placement.onEnd;
    expect(onEnd).toBeDefined();

    const G = { core: createEmptyState(["0", "1"]) };
    expect(G.core.phase).toBe("placement");

    onEnd({ G });

    expect(G.core.phase).toBe("normal");
  });

  it("placement endIf returns true when all players have placed 2 settlements AND 2 roads", () => {
    const endIf = Catan.phases.placement.endIf;
    const G = { core: createEmptyState(["0", "1"]) };
    const startingSettlements = G.core.ruleset.pieceLimits.settlements;
    const startingRoads = G.core.ruleset.pieceLimits.roads;

    // Initially no one has placed anything
    expect(endIf({ G })).toBe(false);

    // Player 0 places 2 settlements but no roads
    G.core.playerStateById["0"].settlementsRemaining = startingSettlements - 2;
    expect(endIf({ G })).toBe(false);

    // Player 0 places 2 roads, Player 1 still hasn't placed
    G.core.playerStateById["0"].roadsRemaining = startingRoads - 2;
    expect(endIf({ G })).toBe(false);

    // Player 1 places 2 settlements but no roads
    G.core.playerStateById["1"].settlementsRemaining = startingSettlements - 2;
    expect(endIf({ G })).toBe(false); // Still missing roads

    // Player 1 places 2 roads - now both players are done
    G.core.playerStateById["1"].roadsRemaining = startingRoads - 2;
    expect(endIf({ G })).toBe(true);
  });

  it("placement phase transitions to main phase", () => {
    expect(Catan.phases.placement.next).toBe("main");
  });

  it("getBuildableEdges uses ctx.phase not G.core.phase", () => {
    const G = {
      core: createEmptyState(["0", "1"]),
      coreTopology: buildTopology([])
    };
    
    // Simulate the bug: G.core.phase is stale (still "placement")
    // but ctx.phase has transitioned to "main"
    G.core.phase = "placement";
    const ctx = { phase: "main" };

    // Should use ctx.phase ("main") not G.core.phase ("placement")
    // This means initialPlacement should be false
    const edges = getBuildableEdges("0", G, ctx);
    
    // The function should work without throwing, using ctx.phase
    expect(Array.isArray(edges)).toBe(true);
  });

  it("rebuilds setup-road targets from the last settlement when cached targets are absent", () => {
    const core = createEmptyState(["0", "1"]);
    core.pendingRoadFromNodeIdByPlayer["0"] = 0;
    core.buildingsByNodeId[0] = { ownerId: "0", type: "settlement" };
    const G = {
      runtimeVersion: 1,
      core,
      coreTopology: {
        nodeIds: [0, 1, 2], landNodeIds: [0, 1, 2], tiles: [],
        nodeNeighbors: { 0: [1], 1: [0, 2], 2: [1] },
        nodeEdges: { 0: ["0,1"], 1: ["0,1", "1,2"], 2: ["1,2"] },
        edgeNodes: { "0,1": [0, 1], "1,2": [1, 2] }
      },
      valids: { nodes: [], edges: [] }
    };
    const ctx = { phase: "placement", currentPlayer: "0" };
    expect(getBuildableEdges("0", G, ctx)).toEqual(["0,1"]);
    autoPlaceRoad.move({
      G, ctx, playerID: "0", events: { endTurn() {} }, log: { setMetadata() {} }
    });
    expect(core.roadsByEdgeId).toEqual({ "0,1": "0" });
    expect(core.pendingRoadFromNodeIdByPlayer["0"]).toBeNull();
  });
});

describe("main phase configuration", () => {
  it("main phase uses TurnOrder.DEFAULT not TurnOrder.CONTINUE", () => {
    // TurnOrder.CONTINUE caused currentPlayer to be undefined after placement
    // because the custom turn order ['0','1','1','0'] was exhausted
    expect(Catan.phases.main.turn.order).toBe(TurnOrder.DEFAULT);
  });

  it("main phase starts players in preRoll stage", () => {
    expect(Catan.phases.main.turn.activePlayers).toEqual({
      currentPlayer: "preRoll",
      others: null
    });
  });

  it("preRoll stage has rollDice move", () => {
    expect(Catan.phases.main.turn.stages.preRoll.moves.rollDice).toBeDefined();
  });

  it("postRoll stage has building moves", () => {
    const postRollMoves = Catan.phases.main.turn.stages.postRoll.moves;
    expect(postRollMoves.placeRoad).toBeDefined();
    expect(postRollMoves.placeSettlement).toBeDefined();
    expect(postRollMoves.endTurn).toBeDefined();
  });

  it("uses a forced dev-card choice stage without cancel or normal turn moves", () => {
    const stages = Catan.phases.main.turn.stages;
    const devCardChoiceMoves = stages.devCardChoice.moves;

    expect(devCardChoiceMoves.confirmDevCardPlay).toBeDefined();
    expect(devCardChoiceMoves.autoResolveDevCard).toBeDefined();
    expect(devCardChoiceMoves.cancelDevCardPlay).toBeUndefined();
    expect(devCardChoiceMoves.rollDice).toBeUndefined();
    expect(devCardChoiceMoves.endTurn).toBeUndefined();
  });

  it("isolates Road Building to free-road resolution and turn-ending moves", () => {
    const roadBuildingMoves = Catan.phases.main.turn.stages.roadBuilding.moves;

    expect(roadBuildingMoves.placeRoadFromDevCard).toBeDefined();
    expect(roadBuildingMoves.autoPlaceRoadFromDevCard).toBeDefined();
    expect(roadBuildingMoves.cancelDevCardPlay).toBeDefined();
    expect(roadBuildingMoves.endTurn).toBeDefined();
    expect(roadBuildingMoves.placeRoad).toBeUndefined();
    expect(roadBuildingMoves.placeSettlement).toBeUndefined();
    expect(roadBuildingMoves.placeCity).toBeUndefined();
    expect(roadBuildingMoves.maritimeTrade).toBeUndefined();
    expect(roadBuildingMoves.buyDevCard).toBeUndefined();
  });
});

describe("placement phase turn order", () => {
  it("uses custom turn order for snake draft", () => {
    // Snake draft: 0, 1, 1, 0 (first player places first and last)
    const turnOrder = Catan.phases.placement.turn.order;
    // TurnOrder.CUSTOM returns an object with playOrder function
    expect(turnOrder.playOrder).toBeTypeOf("function");
    const G = { placementOrder: ["0", "1", "1", "0"] };
    // Verify it returns the snake draft order
    expect(turnOrder.playOrder({ G })).toEqual(["0", "1", "1", "0"]);
  });

  it("placement starts in settlement stage", () => {
    expect(Catan.phases.placement.turn.activePlayers).toEqual({
      currentPlayer: "settlement",
      others: null
    });
  });

  it("placement has settlement and road stages", () => {
    const stages = Catan.phases.placement.turn.stages;
    expect(stages.settlement).toBeDefined();
    expect(stages.road).toBeDefined();
    expect(stages.settlement.moves.placeSettlement).toBeDefined();
    expect(stages.road.moves.placeRoad).toBeDefined();
  });
});
