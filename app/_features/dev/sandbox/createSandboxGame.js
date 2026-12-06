import { MockRandom } from "boardgame.io/dist/cjs/testing.js";
import { createCatanGame } from "../../../../lib/game-runtime/Game";

export function createSandboxGame(preset) {
  const baseGame = createCatanGame();
  const setupData = preset?.devScenarioState
    ? { devScenarioState: preset.devScenarioState }
    : undefined;

  return {
    ...baseGame,
    plugins: preset?.fixedDice
      ? [...baseGame.plugins, MockRandom({ D6: () => [...preset.fixedDice] })]
      : baseGame.plugins,
    setup: (ctxBundle) => baseGame.setup(ctxBundle, setupData)
  };
}
