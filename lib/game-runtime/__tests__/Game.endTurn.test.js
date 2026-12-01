import { expect, it } from "vitest";
import { Catan } from "../Game";
import { InitializeGame, CreateGameReducer } from "boardgame.io/dist/cjs/internal.js";

it("advances the turn through the registered post-roll move", () => {
  const game = { ...Catan, seed: "end-turn" };
  const reduce = CreateGameReducer({ game, isClient: false });
  const state = structuredClone(InitializeGame({ game, numPlayers: 2 }));
  state.ctx.phase = "main";
  state.ctx.activePlayers = { "0": "postRoll" };
  state.G.core.phase = "normal";
  state.G.core.turn.phase = "postRoll";
  state.G.core.turn.hasRolled = true;
  const next = reduce(state, { type: "MAKE_MOVE", payload: { type: "endTurn", playerID: "0", args: [] } });
  expect(next.ctx.currentPlayer).toBe("1");
  expect(next.G.gameLog).toContainEqual(expect.objectContaining({ type: "turn:end", actorId: "0" }));
});
