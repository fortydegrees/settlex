// Read the confirmed frame that owns the effect. The displayed board can still
// be a move behind, and only the buyer receives a card face.
export function isWinningAction(payload, props) {
  const end = props?.ctx?.gameover ?? props?.G?.core?.gameOver;
  return end?.reason === "victoryPoints" && end.winnerId != null &&
    String(end.winnerId) === String(payload.playerId);
}

export function presentDevCardStart(bus, payload, props, onWinningCard) {
  const effectId = payload.effectId;
  bus.emit({ type: "devcard:play:start", payload, effectId });
  if (payload.cardType !== "knight" || !isWinningAction(payload, props)) return;

  // A winning knight ends the game before the robber can supply the usual
  // resolve. The runner waits for the entire entrance, including a public flip.
  bus.emit({
    type: "devcard:play:resolve",
    effectId,
    payload: { ...payload, phase: "resolve" },
    onAwardComplete: onWinningCard?.(payload),
  });
}
