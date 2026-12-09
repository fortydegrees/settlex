export const getVisibleDiceRoll = (G) => {
  if (!G?.core?.turn?.hasRolled) return null;
  if (!Array.isArray(G.diceRoll) || G.diceRoll.length < 2) return null;
  return G.diceRoll;
};

export function getDiscardRequirement({
  isGameOver,
  coreTurn,
  playerID,
  player
} = {}) {
  const needsToDiscard =
    !isGameOver && (coreTurn?.pendingDiscards?.includes(playerID) ?? false);
  const resourceCount = Array.isArray(player?.resources)
    ? player.resources.length
    : 0;

  return {
    needsToDiscard,
    discardCount: needsToDiscard ? Math.floor(resourceCount / 2) : 0
  };
}

export function getTurnCommandState({
  isGameOver,
  isConnected = true,
  playerID,
  ctx,
  liveCtx = ctx,
  core,
  coreTurn
} = {}) {
  // The board keeps its previous state while dice and card effects play.
  // Accept input only while that turn and stage are still current.
  const stage = ctx?.activePlayers?.[playerID];
  const canAct = isConnected && !isGameOver && !liveCtx?.gameover && playerID != null &&
    String(ctx?.currentPlayer) === String(playerID) &&
    String(liveCtx?.currentPlayer) === String(playerID) &&
    liveCtx?.turn === ctx?.turn && liveCtx?.activePlayers?.[playerID] === stage;

  return {
    canRoll: Boolean(
      canAct &&
        stage === "preRoll" &&
        core?.phase === "normal" &&
        coreTurn?.phase === "preRoll"
    ),
    canEnd: Boolean(
      canAct &&
        stage === "postRoll" &&
        core?.phase === "normal" &&
        coreTurn?.hasRolled &&
        coreTurn?.phase === "postRoll" &&
        (coreTurn?.pendingDiscards?.length ?? 0) === 0
    )
  };
}

export function getHasBlockingModal({
  tradeDrawerVisible,
  needsToDiscard,
  devPlayModalVisible,
  showGameOverModal,
  showPostgame,
  showGameSettings,
  showGameRules
} = {}) {
  return Boolean(
    tradeDrawerVisible ||
      needsToDiscard ||
      devPlayModalVisible ||
      showGameOverModal ||
      showPostgame ||
      showGameSettings ||
      showGameRules
  );
}
