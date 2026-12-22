// Opening times use the Colonist adapter's scale. The in-game pauses below
// were tuned to the length of the SettleHex animations at 0.2.
const PACE = 0.3;
const BOARD_REFERENCE_PACE = 0.2;

// These effects run on the board without reserving time in the effects queue.
// Use only public event types, never the card drawn or the bot's next decision.
const AFTER_EFFECT_MS = {
  buyDevCardReveal: 1350,
  maritimeTrade: 1500,
  devCardPlayStarted: 1200,
  devCardPlayResolved: 1200,
  robberMove: 1100,
  robberSteal: 1650,
  discardResources: 1000
};

export function settleGraphDelayMs(state, stage) {
  if (stage === "preGame:waiting") return 0;
  if (stage === "placement:settlement") {
    // The same seat ends the first half and starts the second half.
    const secondPlacement = state.ctx.playOrderPos >= state.ctx.numPlayers;
    return Math.round((secondPlacement ? 7500 : 15000) * PACE);
  }

  const effects = state.plugins?.effects?.data;
  // The queue already includes the roll and any payout, so these delays overlap.
  let delay = stage === "main:preRoll" ? 700 : 850;
  for (const effect of effects?.queue ?? []) {
    if (stage === "main:preRoll" && effect.type === "placePiece" && effect.payload?.initialPlacement) {
      // The opening ripple follows the last road before the first roll.
      delay = Math.max(delay, 1400);
    }
    delay = Math.max(delay, AFTER_EFFECT_MS[effect.type] ?? 0);
  }
  const animationMs = Math.round((effects?.duration ?? 0) * 1000);
  const referenceMs = Math.max(delay, animationMs);
  return Math.max(animationMs, Math.round(referenceMs * PACE / BOARD_REFERENCE_PACE));
}
