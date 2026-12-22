import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { opponentMoveStatus } from "../../../game/mobile-duel/OpponentMove";
import { startPractice, chooseMove, play, viewFor } from "../practice";

function describeTurn(frame) {
  const element = opponentMoveStatus({
    entries: frame.G.gameLog, ctx: frame.ctx, playerID: "0", name: "Ash",
  });
  return element && renderToStaticMarkup(element);
}

describe("opponent moves in the waiting command", () => {
  it("shows a real roll through its payout, the trade and build, then clears on handover", () => {
    let state = startPractice({ scene: "trade" });
    const status = () => describeTurn(viewFor(state, "0"));
    const act = () => {
      state = play(state, "1", chooseMove(state, "1"));
      return status();
    };
    expect(status()).toBeNull();
    const core = state.G.core;
    const hands = Object.values(core.playerStateById).flatMap(player => player.resources);
    expect(hands.length + core.bank.resources.length).toBe(95);
    expect(act()).toContain("Ash rolled 8");
    expect(state.G.gameLog.at(-1).type).toBe("resource:gain");
    const trade = act();
    expect(trade).toContain("Ash traded");
    expect(trade).toMatch(/4<img[^>]*alt="Wood".* for .*1<img[^>]*alt="Brick"/);
    expect(act()).toContain("Ash built a road");
    expect(act()).toBeNull();
    expect(state.ctx.activePlayers["0"]).toBe("preRoll");
  });

  it("preserves a mandatory discard, hides purchases and never repeats an old turn", () => {
    const ctx = { turn: 7, phase: "main", currentPlayer: "1", activePlayers: { "1": "postRoll" } };
    const entry = { turn: 7, phase: "main", actorId: "1", type: "dev:buy", data: { cardType: "knight" } };
    const G = { gameLog: [entry] };
    const status = describeTurn({ G, ctx });
    expect(status).toContain("Ash bought a dev card");
    expect(status).not.toMatch(/knight/i);
    expect(describeTurn({ G, ctx: { ...ctx, activePlayers: { "0": "robberDiscard" } } })).toBeNull();
    expect(describeTurn({ G, ctx: { ...ctx, turn: 8 } })).toBeNull();
    expect(describeTurn({ G, ctx: { ...ctx, gameover: true } })).toBeNull();
  });
});
