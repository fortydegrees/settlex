import { buildableNodes, canAfford, canPlaceRobber, getPlayableDevCardCounts, getRobberVictims, TileTypes } from "@settlehex/game-core";
import { describe, expect, it } from "vitest";
import { buildSandboxActivePlayers } from "../activePlayers";
import {
  SANDBOX_PRESETS,
  buildSandboxMatchMetadata,
  coerceViewerSeat,
  getSandboxPreset
} from "../presets";

describe("Dev sandbox presets", () => {
  it("exports the approved v1 preset ids", () => {
    expect(SANDBOX_PRESETS.map((preset) => preset.id)).toEqual([
      "default",
      "pre-roll",
      "port-ownership",
      "port-claim",
      "production-eight",
      "production-eight-current",
      "post-roll",
      "paid-builds",
      "duel-cards",
      "duel-full-hand",
      "duel-robber",
      "settlement-placement",
      "road-placement",
      "final-road",
      "discard",
      "robber-move",
      "trade-ready",
      "sparse-hand",
      "dev-card-ready",
      "play-dev-cards",
      "monopoly",
      "year-of-plenty",
      "game-over"
    ]);
  });

  it("includes every resource and all five development stacks in a playable duel", () => {
    const { core } = getSandboxPreset("duel-full-hand").devScenarioState;
    const { resources, devCards } = core.playerStateById["0"];
    expect(core.players).toEqual(["0", "1"]);
    expect(new Set(resources).size).toBe(5);
    expect(new Set(devCards).size).toBe(5);
    expect(devCards.length).toBeGreaterThan(5);
    expect(core.turn.phase).toBe("postRoll");
  });

  it("exercises card choices and the robber on the two-seat board", () => {
    const cards = getSandboxPreset("duel-cards").devScenarioState;
    const robber = getSandboxPreset("duel-robber").devScenarioState;
    expect(cards.core.players).toEqual(["0", "1"]);
    expect(robber.core.players).toEqual(["0", "1"]);
    expect(getPlayableDevCardCounts(cards.core, "0", cards.coreTopology)).toMatchObject({
      knight: 1, roadBuilding: 1, yearOfPlenty: 1, monopoly: 1,
    });
    expect(robber.core.turn.phase).toBe("robberMove");
    expect(robber.core.playerStateById["1"].resources.length).toBeGreaterThan(0);
  });

  it("offers each development card with both a multi-player and an empty Monopoly", () => {
    const { devScenarioState: { core, coreTopology } } = getSandboxPreset("play-dev-cards");
    expect(getPlayableDevCardCounts(core, "0", coreTopology)).toMatchObject({
      knight: 1, roadBuilding: 1, yearOfPlenty: 1, monopoly: 1,
    });
    const hands = core.players.slice(1).map(id => core.playerStateById[id].resources);
    expect(hands.every(hand => hand.includes("Wood"))).toBe(true);
    expect(hands.flat()).not.toContain("Ore");
  });

  it.each([["monopoly", "monopoly"], ["year-of-plenty", "yearOfPlenty"]])(
    "opens the %s resource picker for the current seat",
    (preset, type) => {
      const { devScenarioState: G } = getSandboxPreset(preset);
      const playerId = G.core.turn.currentPlayerId;
      expect(G.devCardPlay).toMatchObject({ type, playerId, startedFromStage: "postRoll" });
      expect(buildSandboxActivePlayers(G)[playerId]).toBe("devCardChoice");
    }
  );
  it("offers a paid settlement and enough resources for every build button", () => {
    const { devScenarioState: { core, coreTopology } } = getSandboxPreset("paid-builds");
    expect(buildableNodes(core, coreTopology, "0", { initialPlacement: false }).length).toBeGreaterThan(0);
    for (const cost of Object.values(core.ruleset.buildCosts)) {
      expect(canAfford(cost, core.playerStateById["0"].resources)).toBe(true);
    }
  });

  it("starts with a port for each player and unoccupied ports for comparison", () => {
    const { devScenarioState: G, playerIds } = getSandboxPreset("port-ownership");
    const owners = G.tiles.filter(({ type }) => type === TileTypes.PORT).map(({ tile }) =>
      Object.values(tile.nodes).map((id) => G.core.buildingsByNodeId[id]?.ownerId).find(Boolean)
    );
    expect(new Set(owners)).toEqual(new Set([...playerIds, undefined]));
  });

  it("replays the brick port claim from a legal empty landing", async () => {
    const { Client } = await import("boardgame.io/client");
    const { createSandboxGame } = await import("../createSandboxGame");
    const preset = getSandboxPreset("port-claim");
    const client = Client({ game: createSandboxGame(preset), numPlayers: 2, playerID: "0" });
    const { G } = client.getState();
    const brick = G.tiles.find(({ type, tile }) => type === TileTypes.PORT && tile.resource === "Brick");
    const [nodeId] = brick.tile.nodes;
    expect(G.valids.nodes).toContain(nodeId);
    expect(G.core.buildingsByNodeId[nodeId]).toBeUndefined();
    client.moves.placeSettlement(nodeId);
    expect(client.getState().G.core.buildingsByNodeId[nodeId]).toMatchObject({ ownerId: "0", type: "settlement" });
  });

  it("opens pre-roll with two playable seats", () => {
    const { playerIds, devScenarioState: G } = getSandboxPreset("pre-roll");
    expect(playerIds).toEqual(["0", "1"]);
    expect(G.core.players.map(String)).toEqual(playerIds);
    expect(G.core.turn).toMatchObject({ phase: "preRoll", hasRolled: false });
  });

  it("lets the last builder place a real road and roll immediately", async () => {
    const { Client } = await import("boardgame.io/client");
    const { createSandboxGame } = await import("../createSandboxGame");
    const preset = getSandboxPreset("final-road");
    const client = Client({ game: createSandboxGame(preset), numPlayers: 2, playerID: "0" });
    const { G, ctx } = client.getState();
    expect(ctx.phase).toBe("placement");
    expect(Object.keys(G.core.roadsByEdgeId)).toHaveLength(3);
    expect(Object.keys(G.core.buildingsByNodeId)).toHaveLength(4);
    expect(G.valids.edges.length).toBeGreaterThan(0);
    client.moves.placeRoad(G.valids.edges[0]);
    const after = client.getState();
    expect(after.ctx).toMatchObject({ phase: "main", currentPlayer: "0", activePlayers: { 0: "preRoll" } });
    expect(after.plugins.effects.data.queue).toContainEqual(expect.objectContaining({
      type: "placePiece",
      payload: expect.objectContaining({ pieceType: "road", initialPlacement: true, id: G.valids.edges[0] }),
    }));
    client.moves.rollDice();
    expect(client.getState().G.core.turn.hasRolled).toBe(true);
  });

  it("coerces an invalid viewer seat to the first legal seat", () => {
    expect(coerceViewerSeat({ playerIds: ["0", "1"] }, "9")).toBe("0");
  });

  it("builds stable local match metadata from the preset player ids", () => {
    const preset = getSandboxPreset("default");
    const metadata = buildSandboxMatchMetadata(preset);

    expect(metadata).toHaveLength(preset.playerIds.length);
    expect(metadata[0]).toMatchObject({
      id: preset.playerIds[0],
      name: "Visitor 1"
    });
    expect(metadata.map((player) => player.id)).toEqual(preset.playerIds);
  });
});

it("starts a duel with both seats over the limit and waiting to discard after a seven", () => {
  const { devScenarioState: G } = getSandboxPreset("discard");
  expect(G.diceRoll).toEqual([3, 4]);
  expect(G.core.turn).toMatchObject({ phase: "robberDiscard", pendingDiscards: ["0", "1"], lastRollTotal: 7 });
  expect(G.core.turn.pendingDiscards.every((id) => (
    G.core.playerStateById[id].resources.length > G.core.ruleset.discardLimit
  ))).toBe(true);
});


it("provides a legal robber target with a nonempty victim hand for feed checks", () => {
  const G = getSandboxPreset("robber-move").devScenarioState;
  const playerId = G.core.turn.currentPlayerId;
  expect(G.tiles.some(({ tile }) =>
    canPlaceRobber(G.core, G.coreTopology, tile.id) &&
    getRobberVictims(G.core, G.coreTopology, tile.id, playerId).some((victimId) =>
      G.core.playerStateById[victimId].resources.length > 0
    )
  )).toBe(true);
});

it.each(["production-eight", "production-eight-current"])("runs the mixed payout through the real roll move in %s", async (id) => {
  const { Client } = await import("boardgame.io/client");
  const { createSandboxGame } = await import("../createSandboxGame");
  const preset = getSandboxPreset(id);
  const client = Client({ game: createSandboxGame(preset), numPlayers: 2, playerID: "0" });
  client.moves.rollDice();
  const { G, plugins } = client.getState();
  expect(G.diceRoll).toEqual([3, 5]);
  const { payload } = plugins.effects.data.queue.find(event => event.type === "distributeCardsFromTile");
  expect(payload.blockedTileIds).toEqual([G.core.robberTileId]);
  expect(payload.cards).toHaveLength(2);
  expect(payload.cards.every(card => card.playerID === "0" && card.tileId !== G.core.robberTileId)).toBe(true);
});
