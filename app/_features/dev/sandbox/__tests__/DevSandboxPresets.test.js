import { canPlaceRobber, getRobberVictims } from "@settlehex/game-core";
import { describe, expect, it } from "vitest";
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
      "production-eight",
      "production-eight-current",
      "post-roll",
      "settlement-placement",
      "road-placement",
      "discard",
      "robber-move",
      "trade-ready",
      "dev-card-ready",
      "game-over"
    ]);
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

it("uses the same completed game for the sandbox board and detailed stats", () => {
  const preset = getSandboxPreset("game-over");
  const { core } = preset.devScenarioState;
  const { stats } = preset.matchStats;
  expect(stats.winnerId).toBe(core.gameOver.winnerId);
  expect(stats.turns).toBeGreaterThan(10);
  expect(stats.players).toHaveLength(preset.playerIds.length);
  expect(stats.players.map(({ id, score }) => [id, score])).toEqual(
    preset.playerIds.map(id => [id, core.playerStateById[id].victoryPoints]),
  );
  expect(stats.dice.some(({ count }) => count > 0)).toBe(true);
  expect(stats.keyMoments.length).toBeGreaterThan(0);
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
