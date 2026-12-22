import { describe, it, expect } from "vitest";
import { startPractice, play, viewFor, chooseMove } from "../practice";

describe("local phone duel", () => {
  it("plays the snake opening and gives each side its own masked hand", () => {
    let state = startPractice({ seed: "phone-1" });
    for (const id of ["0", "1", "1", "0"]) {
      expect(state.ctx.currentPlayer).toBe(id);
      for (const stage of ["settlement", "road"]) {
        expect(state.ctx.activePlayers[id]).toBe(stage);
        const choice = chooseMove(state, id);
        const next = play(state, id, choice);
        expect(next._stateID).toBeGreaterThan(state._stateID);
        state = next;
      }
    }
    expect(state.ctx.phase).toBe("main");
    expect(state.ctx.activePlayers["0"]).toBe("preRoll");
    const before = viewFor(state, "0");
    expect(before.G.core.playerStateById["0"].resources.length).toBeGreaterThan(0);
    expect(before.G.core.playerStateById["1"].resources.every((card) => card === "hidden")).toBe(true);
    expect(before.G.core.devDeck.every((card) => card === "hidden")).toBe(true);
    expect(play(state, "1", { move: "rollDice" })).toBe(state);
    expect(play(state, "0", { move: "rollDice" }).ctx.activePlayers["0"]).not.toBe("preRoll");
    expect(before.ctx.activePlayers["0"]).toBe("preRoll");
  });
  it.each([
    ["hand", "postRoll"],
    ["seven", "robberDiscard"],
  ])("deals a playable %s example", (scene, stage) => {
    const state = startPractice({ scene });
    const core = state.G.core;
    const [me, other] = Object.values(core.playerStateById);
    expect(me.resources.length + other.resources.length + core.bank.resources.length).toBe(95);
    expect(me.devCards.length + core.devDeck.length).toBe(25);
    const rolled = play(state, "0", { move: "rollDice" });
    expect(rolled.ctx.activePlayers["0"]).toBe(stage);
    if (scene === "seven") {
      expect(play(rolled, "0", { move: "autoDiscard" }).ctx.activePlayers["0"]).toBe("moveRobber");
    } else {
      expect(chooseMove(rolled, "0").move).toMatch(/placeCity|placeSettlement/);
    }
  });
  it.each(["duel-1", "duel-2", "duel-3"])(
    "finishes a legal two-seat practice game without waiting on a human (%s)",
    (seed) => {
      let state = startPractice({ seed });
      const seen = new Set();
      for (let i = 0; !state.ctx.gameover && i < 1400; i++) {
        const id = state.G.core.turn.pendingDiscards[0] ?? state.ctx.currentPlayer;
        const choice = chooseMove(state, id);
        seen.add(choice.move);
        const next = play(state, id, choice);
        if (next === state) throw Error(JSON.stringify([state.ctx.turn, state.ctx.activePlayers, choice]));
        state = next;
      }
      expect(seen.has("rollDice")).toBe(true);
      expect(seen.has("endTurn")).toBe(true);
      expect(state.ctx.gameover).toBeTruthy();
    },
    15000,
  );
});
