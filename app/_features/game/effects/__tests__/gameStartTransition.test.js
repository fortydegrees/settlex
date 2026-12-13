import { describe, expect, it, vi } from "vitest";

import { createMatchOpening } from "../../../matches/room/matchOpening";
import { createEffectBus } from "../EffectBus";
import { registerEffects } from "../registry";
import {
  consumeGameStartTransition,
  markGameStartTransition,
  playGameStartTransition,
} from "../gameStartTransition.js";

const createStorage = () => {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    removeItem: (key) => values.delete(key),
    setItem: (key, value) => values.set(key, value),
  };
};

describe("game-start transitions", () => {
  it("holds the turn cue until the committed ripple and opening sound play together", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
    try {
      const storage = createStorage();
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
      markGameStartTransition({ storage, matchID });
      opening.begin(matchID, "departure");
      opening.enter(matchID);
      playGameStartTransition({
        storage, matchID, opening, bus,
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
    const storage = createStorage();
    const events = [];
    let cue;
    markGameStartTransition({ storage, matchID: "fresh-duel", now: 1_000 });
    const options = {
      storage,
      matchID: "fresh-duel",
      now: 1_500,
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

  it("consumes and emits at the audio boundary as one operation", () => {
    const storage = createStorage();
    const events = [];
    markGameStartTransition({ storage, matchID: "audio-duel", now: 1_000 });

    expect(
      playGameStartTransition({
        storage,
        matchID: "audio-duel",
        now: 1_500,
        audio: { unlock: () => events.push("unlock") },
        bus: { emit: (event) => events.push(event) },
      })
    ).toBe(true);
    expect(events).toEqual([
      "unlock",
      { type: "cue", payload: { name: "game:start" } },
    ]);

    expect(
      playGameStartTransition({
        storage,
        matchID: "audio-duel",
        now: 1_600,
        audio: { unlock: () => events.push("unlock-again") },
        bus: { emit: (event) => events.push(event) },
      })
    ).toBe(false);
    expect(events).toHaveLength(2);
  });

  it("is consumed once by the matching freshly loaded game", () => {
    const storage = createStorage();

    expect(
      markGameStartTransition({ storage, matchID: "fresh-duel", now: 1_000 })
    ).toBe(true);
    expect(
      consumeGameStartTransition({
        storage,
        matchID: "fresh-duel",
        now: 1_500,
      })
    ).toBe(true);
    expect(
      consumeGameStartTransition({
        storage,
        matchID: "fresh-duel",
        now: 1_600,
      })
    ).toBe(false);
  });

  it("does not play for a direct link, another match, or a stale transition", () => {
    const directStorage = createStorage();
    expect(
      consumeGameStartTransition({
        storage: directStorage,
        matchID: "direct-duel",
        now: 2_000,
      })
    ).toBe(false);

    const wrongMatchStorage = createStorage();
    markGameStartTransition({
      storage: wrongMatchStorage,
      matchID: "expected-duel",
      now: 2_000,
    });
    expect(
      consumeGameStartTransition({
        storage: wrongMatchStorage,
        matchID: "other-duel",
        now: 2_100,
      })
    ).toBe(false);

    const staleStorage = createStorage();
    markGameStartTransition({
      storage: staleStorage,
      matchID: "stale-duel",
      now: 2_000,
    });
    expect(
      consumeGameStartTransition({
        storage: staleStorage,
        matchID: "stale-duel",
        now: 123_000,
      })
    ).toBe(false);
  });
});
