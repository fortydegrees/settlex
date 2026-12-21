import { MockRandom } from "boardgame.io/dist/cjs/testing.js";
import { createCatanGame } from "../../../../lib/game-runtime/Game";

export function createSandboxGame(preset) {
  const baseGame = createCatanGame();
  if (preset?.id === "final-road") {
    // boardgame.io starts a new turn after seeding G. Resume the last
    // snake turn so the same seat gets the first roll as in a full opening.
    const { turn } = baseGame.phases.placement;
    turn.order.first = ({ G }) => G.placementOrder.length - 1;
    turn.activePlayers.currentPlayer = "road";
  }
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
