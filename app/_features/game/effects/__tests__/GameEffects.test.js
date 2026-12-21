import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { bindGameFeedback } from "../gamePresentation";
import { createEffectBus } from "../EffectBus";
import { registerEffects } from "../registry";
import { isWinningAction, presentDevCardStart } from "../winningCard";

describe("GameEffects", () => {
  it("wires distributeCardsFromTile to resource distribution events", () => {
    const path = fileURLToPath(
      new URL("../GameEffects.js", import.meta.url)
    );
    const source = fs.readFileSync(path, "utf8");
    expect(source).toContain("useEffectListener");
    expect(source).toContain("distributeCardsFromTile");
    expect(source).toContain("resource:distribution");
    expect(source).toContain("roll");
    expect(source).toContain("dice:roll");
    expect(source).toContain("planCue(\"dice:roll\")");
    expect(source).toContain("dice:roll:timeline");
    expect(source).toContain("turn:start");
  });

  it("unlocks haptics once and retries audio on gestures and tab return until the game closes", () => {
    vi.stubGlobal("window", new EventTarget());
    vi.stubGlobal("document", new EventTarget());
    const audio = { unlock: vi.fn(), resume: vi.fn() };
    const haptics = { unlock: vi.fn() };
    const dispose = bindGameFeedback(audio, haptics);
    try {
      window.dispatchEvent(new Event("keydown"));
      expect(haptics.unlock).not.toHaveBeenCalled();
      for (const type of ["pointerdown", "click", "pointerdown"]) {
        window.dispatchEvent(new Event(type));
      }
      expect(haptics.unlock).toHaveBeenCalledOnce();
      expect(audio.unlock).toHaveBeenCalledTimes(4);
      document.hidden = true;
      document.dispatchEvent(new Event("visibilitychange"));
      expect(audio.resume).not.toHaveBeenCalled();
      document.hidden = false;
      document.dispatchEvent(new Event("visibilitychange"));
      expect(audio.resume).toHaveBeenCalledOnce();
      dispose();
      window.dispatchEvent(new Event("click"));
      document.dispatchEvent(new Event("visibilitychange"));
      expect(audio.unlock).toHaveBeenCalledTimes(4);
      expect(audio.resume).toHaveBeenCalledOnce();
    } finally {
      dispose();
      vi.unstubAllGlobals();
    }
  });

  it("wires buyDevCardReveal to buyer-only reveal events", () => {
    const path = fileURLToPath(
      new URL("../GameEffects.js", import.meta.url)
    );
    const source = fs.readFileSync(path, "utf8");
    expect(source).toContain("buyDevCardReveal");
    expect(source).toContain("devcard:reveal");
  });
});

describe("winning card effects", () => {
  const props = { G: { core: { gameOver: { reason: "victoryPoints", winnerId: "0" } } } };
  const knight = {
    playerId: "0", phase: "start", cardType: "knight", effectId: "knight:0",
    previousKnightsPlayed: 2, nextKnightsPlayed: 3, nextLargestArmyOwnerId: "0",
  };

  it("recognises a winning purchase even when the face is masked", () => {
    expect(isWinningAction({ playerId: "0" }, props)).toBe(true);
    expect(isWinningAction({ playerId: "1" }, props)).toBe(false);
    expect(isWinningAction({ playerId: "0" }, {})).toBe(false);
    expect(isWinningAction(knight, { ctx: { gameover: { winnerId: "0", reason: "Resignation" } } })).toBe(false);
  });

  it("finishes the winning knight without waiting for a robber move, once for each viewer", () => {
    for (const playerID of ["0", "1", null]) {
      const bus = createEffectBus();
      const events = [];
      const release = vi.fn();
      registerEffects({ bus, effects: { devCardPlay: event => events.push(event) } });
      presentDevCardStart(bus, knight, { ...props, playerID }, () => release);
      // A skipped robber can also send the ordinary resolve in the same queue.
      bus.emit({ type: "devcard:play:resolve", effectId: knight.effectId, payload: { ...knight, phase: "resolve" } });
      expect(events.map(event => event.payload.phase)).toEqual(["start", "resolve"]);
      expect(events[1].payload).toMatchObject({ ...knight, phase: "resolve" });
      expect(events[1].onAwardComplete).toBe(release);
      expect(release).not.toHaveBeenCalled();
    }
  });

  it("keeps ordinary knights parked and lets other cards follow their usual flow", () => {
    const hold = vi.fn();
    for (const [payload, state] of [[knight, {}], [{ ...knight, cardType: "roadBuilding" }, props]]) {
      const bus = createEffectBus();
      const play = vi.fn();
      registerEffects({ bus, effects: { devCardPlay: play } });
      presentDevCardStart(bus, payload, state, hold);
      expect(play).toHaveBeenCalledOnce();
      expect(play.mock.calls[0][0].payload.phase).toBe("start");
    }
    expect(hold).not.toHaveBeenCalled();
  });
});
