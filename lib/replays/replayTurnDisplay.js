export const isReplaySetupState = (state) =>
  state?.ctx?.phase === "preGame" || state?.ctx?.phase === "placement" || state?.G?.core?.phase === "placement";

// boardgame.io counts placement turns. The notation player starts normal play
// at 1. Keep controller turns for navigation and use normal turns for labels.
export function buildReplayTurnDisplay(frames) {
  const firstMainTurn = frames.some(({ state }) => isReplaySetupState(state))
    ? frames.find(({ state }) => !isReplaySetupState(state) && state?.ctx?.turn > 0)?.state.ctx.turn
    : 1;

  return (turn, state) => {
    if (isReplaySetupState(state) || firstMainTurn == null) return 0;
    if (!Number.isInteger(turn) || turn < 0) return null;
    return Math.max(0, turn - firstMainTurn + 1);
  };
}
