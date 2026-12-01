import { describe, expect, it, vi } from "vitest";

const DEBUG_MOVE_NAMES = [
  "DEBUG_loadState",
  "DEBUG_setScenario",
  "DEBUG_takeCardsFromBank",
  "DEBUG_takeDevCards",
  "DEBUG_captureScenarioState",
  "DEBUG_clearCapturedScenarioState"
];

const loadCatanForEnv = async (nodeEnv) => {
  const previousEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = nodeEnv;
  vi.resetModules();

  try {
    const { Catan } = await import("../Game");
    return Catan;
  } finally {
    process.env.NODE_ENV = previousEnv;
    vi.resetModules();
  }
};

const getStageMoveMaps = (game) => [
  game.phases.preGame.turn.stages.waiting.moves,
  game.phases.placement.turn.stages.settlement.moves,
  game.phases.placement.turn.stages.road.moves,
  game.phases.main.turn.stages.preRoll.moves,
  game.phases.main.turn.stages.robberDiscard.moves,
  game.phases.main.turn.stages.postRoll.moves,
  game.phases.main.turn.stages.moveRobber.moves,
  game.phases.main.turn.stages.devCardChoice.moves
];

describe("debug move exposure", () => {
  it("hides debug moves in production", async () => {
    const game = await loadCatanForEnv("production");

    for (const moveName of DEBUG_MOVE_NAMES) {
      expect(game.moves?.[moveName]).toBeUndefined();
      for (const stageMoves of getStageMoveMaps(game)) {
        expect(stageMoves?.[moveName]).toBeUndefined();
      }
    }
  });

  it.each(["development", "test"])("keeps debug moves in %s", async (nodeEnv) => {
    const game = await loadCatanForEnv(nodeEnv);

    for (const moveName of DEBUG_MOVE_NAMES) {
      expect(game.moves?.[moveName]).toBeDefined();
      expect(
        getStageMoveMaps(game).some((stageMoves) => stageMoves?.[moveName])
      ).toBe(true);
    }
  });

  it("keeps debug moves disabled in an unrecognised environment", async () => {
    const game = await loadCatanForEnv("staging");
    expect(game.moves.DEBUG_loadState).toBeUndefined();
  });
});
