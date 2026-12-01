import { describe, expect, it, vi } from "vitest";
import { makeDeterministicRng } from "@settlehex/game-core";
import { Catan } from "../Game";

const createRandom = (seed = 123) => ({
  Number: makeDeterministicRng(seed),
  Shuffle: (items) => items
});

describe("Catan setup board config", () => {
  it.each([
    { modeId: "unknown" },
    { modeId: "standard-4p" },
    { rulesetId: "unknown" },
    { boardSourceId: "unknown" },
    { boardConfigId: "standard-random" },
    { boardConfig: {}, boardSourceId: "generated-random-v1" }
  ])("rejects unsupported setup during match validation (%j)", (setupData) => {
    expect(Catan.validateSetupData(setupData, 2)).toEqual(expect.any(String));
  });

  it("rejects a custom board config through production setup validation", async () => {
    const previousEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    vi.resetModules();

    try {
      const { Catan: ProductionCatan } = await import("../Game");
      expect(
        ProductionCatan.validateSetupData(
          { boardConfig: { specId: "standard-4p" } },
          2
        )
      ).toBe("Custom board configurations are disabled in production.");
    } finally {
      process.env.NODE_ENV = previousEnv;
      vi.resetModules();
    }
  });

  it("keeps non-current seats Stage.NULL-active so they can use global moves", () => {
    expect(Catan.phases.placement.turn.activePlayers).toEqual({
      currentPlayer: "settlement",
      others: null
    });
    expect(Catan.phases.main.turn.activePlayers).toEqual({
      currentPlayer: "preRoll",
      others: null
    });
  });

  it("uses boardSourceId from setupData", () => {
    const ctx = { numPlayers: 2, phase: "placement" };
    const random = createRandom();
    const setupData = { boardSourceId: "generated-random-v1" };

    const G = Catan.setup({ ctx, random }, setupData);

    expect(G.core.caches).toBeUndefined();
    expect(G.boardSourceId).toBe("generated-random-v1");
    expect(G.boardConfigId).toBe("standard-random");
    expect(G.boardProvenance).toEqual({
      sourceKind: "generated",
      generatorFamily: "freeform-random",
      generatorVersion: "freeform-random-v1"
    });
  });

  it("resolves duel mode to duel rules and the fair catalog board source", () => {
    const ctx = { numPlayers: 2, phase: "placement" };
    const random = {
      Number: () => 0,
      Shuffle: (items) => items
    };

    const G = Catan.setup({ ctx, random }, { modeId: "duel" });

    expect(G.modeId).toBe("duel");
    expect(G.rulesetId).toBe("duel");
    expect(G.boardSourceId).toBe("duel-fair-official-v1");
    expect(G.boardConfigId).toBe("standard-official-spiral");
    expect(G.boardProvenance).toMatchObject({
      sourceKind: "catalog",
      catalogId: "duel-fair-official-v1",
      catalogRank: 1,
      generatorVersion: "official-spiral-v1"
    });
    expect(G.core.ruleset.victoryPointsToWin).toBe(15);
    expect(G.core.ruleset.diceMode).toBe("balanced");
    expect(G.diceState?.mode).toBe("balanced");
  });

  it("defaults 2-player setup to duel ruleset", () => {
    const ctx = { numPlayers: 2, phase: "placement" };
    const random = {
      Number: () => 0,
      Shuffle: (items) => items
    };

    const G = Catan.setup({ ctx, random }, {});

    expect(G.modeId).toBe("duel");
    expect(G.boardSourceId).toBe("duel-fair-official-v1");
    expect(G.boardConfigId).toBe("standard-official-spiral");
    expect(G.boardProvenance).toMatchObject({
      sourceKind: "catalog",
      catalogId: "duel-fair-official-v1",
      catalogRank: 1,
      generatorVersion: "official-spiral-v1"
    });
    expect(G.core.ruleset.victoryPointsToWin).toBe(15);
    expect(G.core.ruleset.discardLimit).toBe(9);
    expect(G.core.ruleset.diceMode).toBe("balanced");
    expect(G.diceState?.mode).toBe("balanced");
  });

  it("keeps standard ruleset defaults for 3+ players", () => {
    const ctx = { numPlayers: 3, phase: "placement" };
    const random = createRandom();

    const G = Catan.setup({ ctx, random }, {});

    expect(G.modeId).toBe("standard-3p");
    expect(G.boardSourceId).toBe("generated-official-spiral-v1");
    expect(G.boardConfigId).toBe("standard-official-spiral");
    expect(G.core.ruleset.victoryPointsToWin).toBe(10);
    expect(G.core.ruleset.discardLimit).toBe(7);
    expect(G.core.ruleset.diceMode).toBe("random");
    expect(G.diceState).toBeNull();
  });

  it("defaults Year of Plenty bank counts to hidden", () => {
    const ctx = { numPlayers: 3, phase: "placement" };
    const random = createRandom();

    const G = Catan.setup({ ctx, random }, {});

    expect(G.gameSettings.showYearOfPlentyBankCounts).toBe(false);
  });

  it("preserves an explicit Year of Plenty bank count setting from setupData", () => {
    const ctx = { numPlayers: 3, phase: "placement" };
    const random = createRandom();

    const G = Catan.setup(
      { ctx, random },
      { gameSettings: { showYearOfPlentyBankCounts: true } }
    );

    expect(G.gameSettings.showYearOfPlentyBankCounts).toBe(true);
  });

  it("boots dev scenarios into the saved turn context outside production", async () => {
    const previousEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "test";
    vi.resetModules();

    try {
      const { Catan: DevCatan } = await import("../Game");
      const ctx = {
        numPlayers: 2,
        phase: "preGame",
        currentPlayer: "0",
        playOrder: ["0", "1"],
        playOrderPos: 0,
        activePlayers: { "0": "waiting", "1": "waiting" }
      };
      const random = {
        Number: makeDeterministicRng(123),
        Shuffle: (items) => items
      };
      const scenarioState = {
        core: {
          players: ["0", "1"],
          phase: "normal",
          turn: {
            currentPlayerId: "1",
            phase: "postRoll",
            pendingDiscards: []
          }
        },
        valids: { nodes: [], edges: [], tiles: [] }
      };

      const G = DevCatan.setup(
        { ctx, random },
        { devScenarioState: scenarioState }
      );

      expect(G.core.phase).toBe("normal");
      expect(ctx.phase).toBe("main");
      expect(ctx.currentPlayer).toBe("1");
      expect(ctx.activePlayers).toEqual({ "0": null, "1": "postRoll" });
    } finally {
      process.env.NODE_ENV = previousEnv;
      vi.resetModules();
    }
  });
});
