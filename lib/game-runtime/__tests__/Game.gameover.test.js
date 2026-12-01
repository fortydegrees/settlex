import { describe, expect, it } from "vitest";
import {
  CreateGameReducer,
  InitializeGame
} from "boardgame.io/dist/cjs/internal.js";
import { createCatanGame } from "../Game";

const game = createCatanGame({
  includeDebugMoves: true,
  includeEffects: false
});

const makeMove = (type, args, playerID) => ({
  type: "MAKE_MOVE",
  payload: { type, args, playerID }
});

describe("game-level end", () => {
  it("awards victory at turn start when a player already qualifies through Longest Road", () => {
    const reducer = CreateGameReducer({ game, isClient: false });
    const before = structuredClone(InitializeGame({ game, numPlayers: 3 }));
    before.ctx.phase = "main";
    before.ctx.activePlayers = { "0": "postRoll", "1": null, "2": null };
    const core = before.G.core;
    core.phase = "normal";
    core.turn.phase = "postRoll";
    core.turn.hasRolled = true;
    // Another player's settlement can split a road and transfer the award
    // to an opponent who was already on eight points.
    for (const node of [0, 3, 6, 9]) {
      core.buildingsByNodeId[node] = { ownerId: "1", type: "city" };
    }
    core.awards.longestRoadOwnerId = "1";

    const after = reducer(before, makeMove("endTurn", [], "0"));
    expect(after.ctx.currentPlayer).toBe("1");
    expect(after.ctx.gameover).toEqual({ winnerId: "1", reason: "victoryPoints" });
    expect(after.G.gameLog.filter((entry) => entry.type === "game:over"))
      .toMatchObject([{ actorId: "1", turn: after.ctx.turn }]);
  });

  it("sets ctx.gameover when a win lands in G.core.gameOver", () => {
    const reducer = CreateGameReducer({ game, isClient: false });
    let state = InitializeGame({ game, numPlayers: 2 });

    const wonG = structuredClone(state.G);
    wonG.core.gameOver = { winnerId: "0", reason: "victoryPoints" };

    state = reducer(state, makeMove("DEBUG_loadState", [{ G: wonG }], "0"));

    expect(state.G.core.gameOver).toEqual({
      winnerId: "0",
      reason: "victoryPoints"
    });
    expect(state.ctx.gameover).toEqual({
      winnerId: "0",
      reason: "victoryPoints"
    });
  });
});
