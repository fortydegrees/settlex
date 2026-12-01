import { INVALID_MOVE } from "boardgame.io/dist/cjs/core.js";
import { normalizeTableTalk } from "../../shared/tableTalk.js";
import { appendGameLog } from "../log/gameLog.js";

// The internal dispatcher and archived replay reducer share the same move arguments.
// Socket clients cannot author the reserved envelope. Normal move arguments pass through.
export function withTableTalk(move, allowTableTalk) {
  const play = typeof move === "function" ? move : move.move;
  function playWithTableTalk(context, ...args) {
    const last = args.at(-1);
    if (last == null || typeof last !== "object" || !Object.hasOwn(last, "settlehexTableTalk")) {
      return play(context, ...args);
    }
    if (!allowTableTalk) return INVALID_MOVE;
    const result = play(context, ...args.slice(0, -1));
    const text = normalizeTableTalk(last.settlehexTableTalk);
    if (result !== INVALID_MOVE && text) {
      appendGameLog(context.G, context.ctx, {
        type: "table:talk", actorId: context.playerID, data: { text }
      });
    }
    return result;
  }
  return typeof move === "function" ? playWithTableTalk : { ...move, move: playWithTableTalk };
}
