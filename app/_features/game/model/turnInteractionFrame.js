// Piece targets, turn prompts and clocks can advance independently of the
// animated hand. An incoming seven still follows its discard / robber sequence.
function isPlacementSequence({ ctx }) {
  return ctx?.phase === "placement" ||
    ctx?.activePlayers?.[ctx.currentPlayer] === "roadBuilding";
}

export function getPlacementInputFrame(presented, live) {
  if (!live?.ctx || presented.isReplay) return null;
  return isPlacementSequence(presented) || isPlacementSequence(live) ? live : null;
}

export function getTurnInteractionFrame(presented, live) {
  if (!live?.G || presented.isReplay) return presented;
  if (getPlacementInputFrame(presented, live)) return live;

  const before = presented.ctx;
  const after = live.ctx;
  if (after.phase === "main" && before.phase === "main") {
    const stage = after.activePlayers?.[after.currentPlayer];
    const turnChanged = before.turn !== after.turn;
    if (stage === "preRoll" && turnChanged) return live;
    const followsRoll = before.activePlayers?.[before.currentPlayer] === "preRoll";
    if (stage === "postRoll" && live.G.core?.turn?.hasRolled && (followsRoll || turnChanged)) {
      return live;
    }
  }
  return presented;
}

export function getBoardPlayerAction(frame, playerID, selectedAction) {
  if (frame.isReplay) return null;
  return playerID != null && frame.ctx.activePlayers?.[playerID] === "roadBuilding"
    ? "roadBuilding"
    : selectedAction;
}
