import { describe, expect, it } from "vitest";
import { INVALID_MOVE } from "boardgame.io/dist/cjs/core.js";
import { resign } from "../moves/terminalMoves.js";

const buildContext = (playerID) => ({
  G: { core: { players: ["0", "1"], gameOver: null }, gameLog: [] },
  ctx: { currentPlayer: "0", turn: 3, phase: "main" },
  playerID,
  events: {}
});

describe("resign", () => {
  it("forfeits the caller even when another player's id is passed", () => {
    const context = buildContext("1");
    resign.move(context, "0");
    expect(context.G.core.gameOver).toMatchObject({ winnerId: "0" });
  });

  it("forfeits the caller when called without arguments", () => {
    const context = buildContext("1");
    resign.move(context);
    expect(context.G.core.gameOver).toMatchObject({ winnerId: "0" });
  });

  it.each([undefined, "9"])("needs a participating caller to resign (%s)", (playerID) => {
    const context = buildContext(playerID);
    expect(resign.move(context)).toBe(INVALID_MOVE);
    expect(context.G.core.gameOver).toBeNull();
  });
});
