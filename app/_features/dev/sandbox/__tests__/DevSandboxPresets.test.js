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
