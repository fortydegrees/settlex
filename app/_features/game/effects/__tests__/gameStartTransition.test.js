import { describe, expect, it, vi } from "vitest";

import { createMatchOpening } from "../../../matches/room/matchOpening";
import { createEffectBus } from "../EffectBus";
import { registerEffects } from "../registry";
import { playGameStartTransition } from "../gameStartTransition.js";

describe("game-start transitions", () => {
  it("holds the turn cue until the committed ripple and opening sound play together", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
    try {
      const matchID = "quick-duel";
      const events = [];
      const opening = createMatchOpening(scene => events.push(scene ?? "uncover"));
      const bus = createEffectBus();
      registerEffects({ bus, effects: { gameOpening: () => events.push("ripple") } });
      let complete;
      bus.on("cue", ({ payload }) => {
        events.push(payload.name);
        complete = payload.onComplete;
      });
      opening.begin(matchID, "departure");
      opening.enter(matchID);
      playGameStartTransition({
        matchID, opening, bus,
        onStart: () => events.push("hold"),
        onComplete: () => events.push("release"),
      });
      expect(events).toEqual(["departure", "hold"]);
      vi.runAllTimers();
      expect(events).toEqual(["departure", "hold", "uncover"]);
      opening.presented();
      expect(events).toEqual(["departure", "hold", "uncover", "ripple", "game:start"]);
      complete();
      expect(events.at(-1)).toBe("release");
    } finally {
      vi.useRealTimers();
    }
  });

  it("holds the next turn cue before emission and forwards playback completion", () => {
    const opening = createMatchOpening(vi.fn());
    const events = [];
    let cue;
    opening.begin("fresh-duel", null);
    const options = {
      opening,
      matchID: "fresh-duel",
      audio: { unlock: () => events.push("unlock") },
      onStart: () => events.push("hold"),
      onComplete: () => events.push("release"),
      bus: { emit: (event) => { cue = event; events.push("cue"); } }
    };

    expect(playGameStartTransition(options)).toBe(true);
    expect(events).toEqual(["unlock", "hold", "cue"]);
    cue.payload.onComplete();
    expect(events).toEqual(["unlock", "hold", "cue", "release"]);
    expect(playGameStartTransition(options)).toBe(false);
    expect(events).toHaveLength(4);
  });

  it("never unlocks audio or holds the turn on a reload, direct visit, wrong match or expired start", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
    try {
      const opening = createMatchOpening(vi.fn());
      const audio = { unlock: vi.fn() };
      const onStart = vi.fn();
      const bus = { emit: vi.fn() };
      const play = (owner, matchID = "duel") =>
        playGameStartTransition({ opening: owner, matchID, audio, onStart, bus });

      expect(play(null)).toBe(false);
      expect(play(opening)).toBe(false);
      opening.begin("duel", null);
      expect(play(createMatchOpening(vi.fn()))).toBe(false);
      expect(play(opening, "other")).toBe(false);
      vi.advanceTimersByTime(60_001);
      expect(play(opening)).toBe(false);
      expect(audio.unlock).not.toHaveBeenCalled();
      expect(onStart).not.toHaveBeenCalled();
      expect(bus.emit).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});
