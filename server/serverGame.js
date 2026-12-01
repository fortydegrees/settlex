import { randomBytes } from "node:crypto";
import { ProcessGameConfig } from "boardgame.io/dist/cjs/internal.js";
import { createCatanGame } from "../lib/game-runtime/Game.js";

// boardgame.io seeds a match from the clock unless the game supplies a seed, and
// a clock-derived seed can be recovered from public information. The seed must
// be read afresh for every match, so it is a getter on the processed game:
// boardgame.io copies an unprocessed config once, which would freeze one seed
// for every match the server ever creates.
const withUnpredictableSeed = (game) =>
  Object.defineProperty(ProcessGameConfig(game), "seed", {
    enumerable: true,
    get: () => randomBytes(16).toString("hex")
  });

// Privileged def: used only by the server's internal dispatch path
// (timers/presence/bots) so it can apply forfeits and auto-starts.
export const ServerCatan = withUnpredictableSeed(
  createCatanGame({
    includeDebugMoves: false,
    includeEffects: true,
    includeServerMoves: true
  })
);

// Socket-facing def: what remote clients are validated against. Server-only
// moves are absent here; server/transport/gameSocketGuard.js enforces which of
// the remaining moves, and nothing but moves, a client may send.
export const SocketCatan = withUnpredictableSeed(
  createCatanGame({
    includeDebugMoves: false,
    includeEffects: true,
    includeServerMoves: false
  })
);
