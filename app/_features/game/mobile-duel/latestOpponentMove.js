const actions = new Set([
  "roll", "trade:maritime", "build:settlement", "build:road", "build:city",
  "dev:buy", "dev:play", "dev:monopolyResult", "discard", "robber:move", "robber:steal",
]);

// Only use rows the local player can already see. A payout (to either
// player) shouldn't replace the roll, and a turn boundary clears the box.
export function latestOpponentMove(entries, ctx, playerID) {
  if (ctx.gameover || ctx.currentPlayer === playerID || ctx.activePlayers?.[playerID] != null) return null;
  for (let i = entries.length - 1; i >= 0; i--) {
    const entry = entries[i];
    if (entry.turn !== ctx.turn || entry.type === "turn:end" || entry.phase !== ctx.phase) break;
    if (entry.actorId === ctx.currentPlayer && actions.has(entry.type)) return entry;
  }
  return null;
}
