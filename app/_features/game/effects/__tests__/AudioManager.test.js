import { existsSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Howl, Howler } from "howler";
import { createEffectBus } from "../EffectBus";
import { createAudioManager, primeGameStartSound } from "../AudioManager";

const howlInstances = [];
const playLog = [];

vi.mock("howler", () => ({
  Howler: { ctx: null },
  Howl: vi.fn((config) => {
    const listeners = new Map();
    const instance = {
      config,
      play: vi.fn(() => {
        const src = Array.isArray(config.src) ? config.src[0] : config.src;
        playLog.push(src);
        return 1;
      }),
      once: vi.fn((event, callback, soundId) => {
        const existing = listeners.get(event) ?? [];
        existing.push({ callback, soundId });
        listeners.set(event, existing);
      }),
      _trigger: (event, soundId = 1) => {
        const callbacks = listeners.get(event) ?? [];
        listeners.delete(event);
        callbacks.forEach((listener) => {
          if (listener.soundId == null || listener.soundId === soundId) {
            listener.callback();
          }
        });
      },
      rate: vi.fn(),
      seek: vi.fn(),
      volume: vi.fn(),
      unload: vi.fn()
    };
    howlInstances.push(instance);
    return instance;
  })
}));

describe("AudioManager", () => {
  const originalDocument = global.document;

  beforeEach(() => {
    howlInstances.length = 0;
    playLog.length = 0;
  });

  afterEach(() => {
    Howler.ctx = null;
    vi.useRealTimers();
    vi.restoreAllMocks();
    global.document = originalDocument;
  });

  it.each(["interrupted", "suspended"])("retries when audio is %s on later gestures even after unlock", async (state) => {
    const audio = createAudioManager();
    const resume = vi.fn().mockRejectedValueOnce(new Error("gesture required")).mockResolvedValue(undefined);
    Howler.ctx = { state: "running", resume };
    audio.unlock();
    expect(resume).not.toHaveBeenCalled();
    Howler.ctx.state = state;
    audio.unlock();
    expect(resume).toHaveBeenCalledOnce();
    await Promise.resolve();
    audio.unlock();
    expect(resume).toHaveBeenCalledTimes(2);
    Howler.ctx.state = "running";
    audio.unlock();
    expect(resume).toHaveBeenCalledTimes(2);
    expect(playLog).toEqual([]);
    audio.destroy();
  });

  it("recovers on return only for an unlocked, unmuted game and stops after teardown", () => {
    const audio = createAudioManager();
    const resume = vi.fn().mockResolvedValue(undefined);
    Howler.ctx = { state: "suspended", resume };
    audio.resume();
    audio.setMuted(true);
    audio.unlock();
    audio.resume();
    expect(resume).not.toHaveBeenCalled();
    audio.setMuted(false);
    expect(resume).toHaveBeenCalledOnce();
    audio.resume();
    expect(resume).toHaveBeenCalledTimes(2);
    audio.destroy();
    audio.resume();
    expect(resume).toHaveBeenCalledTimes(2);
  });

  it("preloads only shipped default assets, including dice variants and lead-ins", () => {
    const audio = createAudioManager();
    try {
      audio.preload();
      const sources = howlInstances.flatMap(({ config }) => config.src);
      const missing = sources.filter((src) =>
        !existsSync(new URL(`../../../../../public${src}`, import.meta.url))
      );
      expect(missing).toEqual([]);
      expect(sources).toEqual(expect.arrayContaining([
        "/sounds/settle.mp3",
        "/sounds/road.mp3",
        "/sounds/die-throw-1.mp3",
        "/sounds/die-throw-4.mp3",
        "/sounds/dice-roll-test/dice_roll1.mp3",
        "/sounds/dice-roll-test/dice_roll4.mp3"
      ]));
    } finally {
      audio.destroy();
    }
  });

  it("decodes Ripple during setup only and reuses it when the last road settles", () => {
    const bus = createEffectBus();
    const audio = createAudioManager({ bus });
    const src = "/sounds/placement-complete.mp3";
    const ripples = () => howlInstances.filter(howl => howl.config.src.includes(src));
    try {
      audio.unlock();
      audio.preload();
      expect(ripples()).toHaveLength(0);
      audio.prepareCue("placement:complete");
      audio.prepareCue("placement:complete");
      expect(ripples()).toHaveLength(1);
      expect(playLog).toEqual([]);
      bus.emit({ type: "cue", payload: { name: "placement:complete" } });
      expect(playLog).toEqual([src]);
      expect(ripples()).toHaveLength(1);
      expect(existsSync(new URL(`../../../../../public${src}`, import.meta.url))).toBe(true);
    } finally {
      audio.destroy();
    }
  });

  it("decodes the opening once, then transfers playback and cleanup to the live game", () => {
    const resume = vi.fn().mockResolvedValue(undefined);
    Howler.ctx = { state: "suspended", resume };
    primeGameStartSound();
    expect(resume).toHaveBeenCalledOnce();
    Howler.ctx.state = "running";
    primeGameStartSound();
    expect(howlInstances).toHaveLength(1);
    expect(playLog).toEqual([]);
    const bus = createEffectBus();
    const audio = createAudioManager({ bus });
    audio.unlock();
    bus.emit({ type: "cue", payload: { name: "game:start" } });
    expect(playLog).toEqual(["/sounds/game-start.mp3"]);
    expect(howlInstances).toHaveLength(1);
    audio.destroy();
    expect(howlInstances[0].unload).toHaveBeenCalledOnce();
  });

  it("plays each cue at its own level when two cues share a recording", () => {
    const bus = createEffectBus();
    const src = "/sounds/card_woosh.mp3";
    const audio = createAudioManager({ bus, theme: {
      travel: { src, volume: 0.4 },
      purchase: { src, volume: 0.34 },
    } });
    audio.preload();
    audio.unlock();
    try {
      for (const name of ["purchase", "travel"]) bus.emit({ type: "cue", payload: { name } });
      const [howl] = howlInstances;
      expect(howl.volume.mock.calls).toEqual([[0.34, 1], [0.4, 1]]);
    } finally {
      audio.destroy();
    }
  });

  it("does not fetch muted cues, releases the opening gate, and keeps the unlock across toggles", () => {
    const bus = createEffectBus();
    const audio = createAudioManager({ bus, settings: { muted: true } });
    const onComplete = vi.fn();
    try {
      audio.unlock();
      audio.preload();
      bus.emit({ type: "cue", payload: { name: "game:start", onComplete } });
      expect(onComplete).toHaveBeenCalledOnce();
      expect(howlInstances).toHaveLength(0);

      audio.setMuted(false);
      bus.emit({ type: "cue", payload: { name: "build:road" } });
      audio.preload();
      const count = howlInstances.length;
      expect(count).toBeGreaterThan(1);
      audio.setMuted(true);
      bus.emit({ type: "cue", payload: { name: "game:win" } });
      audio.setMuted(false);
      audio.preload();
      bus.emit({ type: "cue", payload: { name: "build:road" } });
      expect(playLog).toEqual(["/sounds/road.mp3", "/sounds/road.mp3"]);
      expect(howlInstances).toHaveLength(count);
    } finally {
      audio.destroy();
    }
  });

  it("loads only the award or outcome that actually plays, even before idle preload", () => {
    const bus = createEffectBus();
    const audio = createAudioManager({ bus });
    try {
      audio.unlock();
      const cue = (name) => bus.emit({ type: "cue", payload: { name } });
      cue("award:claim:road");
      audio.preload();
      cue("award:claim:road");
      cue("game:lose");
      const rare = howlInstances.flatMap(({ config }) => config.src)
        .filter(src => /\/(award-|game-|trade-offer)/.test(src));
      expect(rare).toEqual(["/sounds/award-road.mp3", "/sounds/game-lose.mp3"]);
      expect(playLog).toEqual(["/sounds/award-road.mp3", "/sounds/award-road.mp3", "/sounds/game-lose.mp3"]);
    } finally {
      audio.destroy();
    }
    const before = howlInstances.length;
    audio.preload();
    expect(howlInstances).toHaveLength(before);
  });

  it("skips the quiet lead-in only for a card played from your own hand", () => {
    const bus = createEffectBus();
    const audio = createAudioManager({ bus });
    audio.unlock();
    try {
      for (const card of ["monopoly", "knight", "roadBuilding", "yearOfPlenty"]) {
        for (const action of ["play", "flip", "resolve"]) {
          bus.emit({ type: "cue", payload: { name: `devcard:${card}:${action}` } });
        }
      }
      bus.emit({ type: "cue", payload: { name: "resource:travel:start" } });
      expect(howlInstances).toHaveLength(1);
      expect(howlInstances[0].seek).toHaveBeenCalledTimes(4);
      expect(howlInstances[0].seek).toHaveBeenCalledWith(0.13, 1);
    } finally {
      audio.destroy();
    }
  });

  it("softens and lowers successive discards without affecting another hand or a trade", () => {
    const bus = createEffectBus();
    const audio = createAudioManager({ bus });
    audio.unlock();
    try {
      const name = "resource:travel:out";
      for (const sequenceIndex of [0, 1, 5, 50, 0, undefined]) {
        bus.emit({ type: "cue", payload: { name, sequenceIndex } });
      }
      const [howl] = howlInstances;
      const levels = howl.volume.mock.calls.map(([level]) => level);
      expect(levels[1]).toBeLessThan(levels[0]);
      expect(levels[2]).toBeLessThan(levels[1]);
      expect(levels[3]).toBeGreaterThan(0);
      expect(levels.slice(-2)).toEqual([levels[0], levels[0]]);
      expect(howl.rate.mock.calls.map(([rate]) => rate)).toEqual([1, 0.994, 0.95, 0.93, 1, 1]);
    } finally {
      audio.destroy();
    }
  });

  it("plans only the audible remainder when a timed clip skips its lead-in", () => {
    const src = "/sounds/card_woosh.mp3";
    const audio = createAudioManager({ theme: {
      card: { src, startMs: 130, durationMsBySrc: { [src]: 335 } }
    } });
    expect(audio.planCue("card").totalDurationMs).toBe(205);
    audio.destroy();
  });

  it("replaces one whole cue while omitted cues keep their default sound", () => {
    const bus = createEffectBus();
    const audio = createAudioManager({ bus, soundOverrides: {
      "build:settlement": { src: "/sounds/road.mp3", volume: 0.2 },
      "turn:end": null
    } });
    audio.unlock();
    for (const name of ["build:settlement", "build:city", "turn:end", "unknown:cue"]) {
      bus.emit({ type: "cue", payload: { name } });
    }
    expect(playLog).toEqual(["/sounds/road.mp3", "/sounds/city.mp3"]);
    audio.destroy();
  });

  it("treats overrides as whole entries and preserves an explicit full-map base", () => {
    global.document = { hidden: true };
    const bus = createEffectBus();
    const audio = createAudioManager({ bus,
      theme: { one: { src: "/sounds/one.mp3" } },
      soundOverrides: { one: { src: "/sounds/two.mp3" } }
    });
    audio.unlock();
    bus.emit({ type: "cue", payload: { name: "one" } });
    bus.emit({ type: "cue", payload: { name: "turn:start" } });
    expect(playLog).toEqual(["/sounds/two.mp3"]);
    global.document.hidden = false;
    bus.emit({ type: "cue", payload: { name: "one" } });
    expect(playLog).toEqual(["/sounds/two.mp3", "/sounds/two.mp3"]);
    expect(audio.planCue("turn:start")).toBeNull();
    audio.destroy();
  });

  it("respects mute for every cue while hidden, including overrides", () => {
    global.document = { hidden: true };
    for (const muted of [true, false]) {
      const bus = createEffectBus();
      const audio = createAudioManager({ bus, settings: { muted }, soundOverrides: {
        "turn:start": { src: "/sounds/road.mp3" },
        "build:settlement": { src: "/sounds/settle.mp3" }
      } });
      audio.unlock();
      bus.emit({ type: "cue", payload: { name: "turn:start" } });
      bus.emit({ type: "cue", payload: { name: "build:settlement" } });
      audio.destroy();
    }
    expect(playLog).toEqual(["/sounds/road.mp3", "/sounds/settle.mp3"]);
  });

  it("cancels overridden delayed layers and unsubscribes on destroy", () => {
    vi.useFakeTimers();
    const bus = createEffectBus();
    const audio = createAudioManager({ bus, soundOverrides: { demo: {
      variants: ["/sounds/road.mp3", "/sounds/settle.mp3"], layers: 2, layerDelayMs: 200
    } } });
    audio.unlock();
    bus.emit({ type: "cue", payload: { name: "demo" } });
    expect(playLog).toEqual(["/sounds/road.mp3"]);
    audio.destroy();
    vi.advanceTimersByTime(500);
    bus.emit({ type: "cue", payload: { name: "demo" } });
    expect(playLog).toEqual(["/sounds/road.mp3"]);
    expect(howlInstances.every(howl => howl.unload.mock.calls.length === 1)).toBe(true);
  });

  it("leaves dice lead-in and layer planning unchanged for unrelated overrides", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const original = createAudioManager();
    const customized = createAudioManager({ soundOverrides: { "turn:end": null } });
    expect(customized.planCue("dice:roll")).toEqual(original.planCue("dice:roll"));
    original.destroy();
    customized.destroy();
  });

  it("plays sound for cue mapping", () => {
    const bus = createEffectBus();
    const audio = createAudioManager({
      bus,
      theme: {
        "resource:pop:start": { src: "/sounds/ui-pop-resource-out.mp3", volume: 0.6 }
      },
      settings: { muted: false }
    });
    audio.unlock();
    bus.emit({ type: "cue", payload: { name: "resource:pop:start" } });
    expect(audio._debugLastPlay()).toBe("resource:pop:start");
  });

  it("can decode just the chosen outcome ahead of the final beat without playing it", () => {
    const bus = createEffectBus();
    const audio = createAudioManager({ bus });
    try {
      audio.unlock();
      audio.setMuted(true);
      audio.prepareCue("game:win");
      expect(howlInstances).toHaveLength(0);
      audio.setMuted(false);
      audio.prepareCue("game:lose");
      expect(howlInstances.map(howl => howl.config.src)).toEqual([["/sounds/game-lose.mp3"]]);
      expect(playLog).toEqual([]);
      bus.emit({ type: "cue", payload: { name: "game:lose" } });
      expect(howlInstances).toHaveLength(1);
      expect(playLog).toEqual(["/sounds/game-lose.mp3"]);
    } finally {
      audio.destroy();
    }
  });

  it("reports the win sound's playback position only once the cold asset is playing", () => {
    const bus = createEffectBus();
    const audio = createAudioManager({ bus });
    const onPlaybackStart = vi.fn();
    audio.unlock();
    bus.emit({ type: "cue", payload: { name: "game:win", onPlaybackStart } });
    expect(onPlaybackStart).not.toHaveBeenCalled();
    howlInstances[0].seek.mockReturnValue(0.015);
    howlInstances[0]._trigger("play");
    expect(onPlaybackStart).toHaveBeenCalledWith(15);
    expect(howlInstances[0].seek).toHaveBeenCalledWith(1);
    audio.destroy();
  });

  it("reports cue completion after actual playback ends, not a guessed duration", () => {
    vi.useFakeTimers();
    const bus = createEffectBus();
    const audio = createAudioManager({ bus });
    const completions = [];
    audio.unlock();
    bus.emit({ type: "cue", payload: { name: "game:start", onComplete: () => completions.push("ended") } });
    vi.advanceTimersByTime(5_000);
    expect(completions).toEqual([]);
    howlInstances[0]._trigger("end");
    expect(completions).toEqual(["ended"]);
    audio.destroy();
  });

  it("releases a waiting sequence if playback fails", () => {
    const bus = createEffectBus();
    const audio = createAudioManager({ bus });
    const completions = [];
    audio.unlock();
    bus.emit({ type: "cue", payload: { name: "game:start", onComplete: () => completions.push("finished") } });
    howlInstances[0]._trigger("playerror");
    howlInstances[0]._trigger("end");
    expect(completions).toEqual(["finished"]);
    audio.destroy();
  });

  it("plays ordinary gameplay cues while hidden", () => {
    global.document = { hidden: true };
    const bus = createEffectBus();
    const audio = createAudioManager({
      bus,
      theme: {
        "resource:pop:start": { src: "/sounds/ui-pop-resource-out.mp3", volume: 0.6 }
      },
      settings: { muted: false }
    });
    audio.unlock();
    bus.emit({ type: "cue", payload: { name: "resource:pop:start" } });
    expect(audio._debugLastPlay()).toBe("resource:pop:start");
  });

  it("plays turn notifications while hidden", () => {
    global.document = { hidden: true };
    const bus = createEffectBus();
    const audio = createAudioManager({
      bus,
      theme: {
        "turn:start": { src: "/sounds/shimmer.mp3", volume: 0.5 }
      },
      settings: { muted: false }
    });
    audio.unlock();
    bus.emit({ type: "cue", payload: { name: "turn:start" } });
    expect(audio._debugLastPlay()).toBe("turn:start");
  });

  it("passes through audio format overrides when provided", () => {
    const bus = createEffectBus();
    const audio = createAudioManager({
      bus,
      theme: {
        "build:settlement": {
          src: "blob://audio",
          volume: 1,
          format: ["mp3"]
        }
      },
      settings: { muted: false }
    });
    audio.unlock();
    bus.emit({ type: "cue", payload: { name: "build:settlement" } });
    expect(Howl).toHaveBeenCalledWith(
      expect.objectContaining({
        format: ["mp3"]
      })
    );
  });

  it("builds a cue plan with shake and throw timing for dice rolls", () => {
    vi.spyOn(Math, "random")
      .mockReturnValueOnce(0)
      .mockReturnValueOnce(0)
      .mockReturnValueOnce(0);

    const bus = createEffectBus();
    const audio = createAudioManager({
      bus,
      theme: {
        "dice:roll": {
          leadIn: {
            variants: ["/sounds/dice-heavy/dice-shake-1.mp3"],
            durationMsBySrc: {
              "/sounds/dice-heavy/dice-shake-1.mp3": 334
            }
          },
          variants: [
            "/sounds/die-throw-1.mp3",
            "/sounds/die-throw-2.mp3"
          ],
          layers: 2,
          startDelayPortion: 0.25,
          impactLeadPortion: 0.5,
          layerDelayMs: [0, 30],
          durationMsBySrc: {
            "/sounds/die-throw-1.mp3": 398,
            "/sounds/die-throw-2.mp3": 515
          },
          randomize: {
            rate: [1, 1]
          }
        }
      },
      settings: { muted: false }
    });

    const plan = audio.planCue("dice:roll");

    expect(plan).toMatchObject({
      cueName: "dice:roll",
      mainStartMs: 334,
      totalDurationMs: 1236,
      leadIn: {
        src: "/sounds/dice-heavy/dice-shake-1.mp3",
        durationMs: 334
      }
    });
    expect(plan.layers).toEqual([
      expect.objectContaining({
        src: "/sounds/die-throw-1.mp3",
        delayMs: 299,
        timelineDelayMs: 100,
        durationMs: 398
      }),
      expect.objectContaining({
        src: "/sounds/die-throw-2.mp3",
        delayMs: 387,
        timelineDelayMs: 129,
        durationMs: 515
      })
    ]);
  });

  it("plays through variants without immediate repeats", () => {
    vi.spyOn(Math, "random")
      .mockReturnValueOnce(0)
      .mockReturnValueOnce(0.9);

    const bus = createEffectBus();
    const audio = createAudioManager({
      bus,
      theme: {
        "dice:roll": {
          variants: ["/sounds/dice_roll1.mp3", "/sounds/dice_roll2.mp3"],
          shuffle: true
        }
      },
      settings: { muted: false }
    });

    audio.unlock();
    bus.emit({ type: "cue", payload: { name: "dice:roll" } });
    bus.emit({ type: "cue", payload: { name: "dice:roll" } });
    bus.emit({ type: "cue", payload: { name: "dice:roll" } });

    expect(playLog).toHaveLength(3);
    expect(playLog[0]).not.toBe(playLog[1]);
    expect(playLog[1]).not.toBe(playLog[2]);
  });

  it("layers two distinct variants for a single cue when requested", () => {
    vi.spyOn(Math, "random")
      .mockReturnValueOnce(0)
      .mockReturnValueOnce(0.8)
      .mockReturnValueOnce(0.2);

    const bus = createEffectBus();
    const audio = createAudioManager({
      bus,
      theme: {
        "dice:roll": {
          variants: [
            "/sounds/die-throw-1.mp3",
            "/sounds/die-throw-2.mp3",
            "/sounds/die-throw-3.mp3",
            "/sounds/die-throw-4.mp3"
          ],
          shuffle: true,
          layers: 2
        }
      },
      settings: { muted: false }
    });

    audio.unlock();
    bus.emit({ type: "cue", payload: { name: "dice:roll" } });

    expect(playLog).toHaveLength(2);
    expect(new Set(playLog).size).toBe(2);
  });

  it("plays a shake lead-in before the layered dice roll when configured", () => {
    const bus = createEffectBus();
    const audio = createAudioManager({
      bus,
      theme: {
        "dice:roll": {
          leadIn: {
            variants: [
              "/sounds/dice-shake-1.mp3",
              "/sounds/dice-shake-2.mp3",
              "/sounds/dice-shake-3.mp3"
            ]
          },
          variants: [
            "/sounds/die-throw-1.mp3",
            "/sounds/die-throw-2.mp3",
            "/sounds/die-throw-3.mp3",
            "/sounds/die-throw-4.mp3"
          ],
          layers: 2
        }
      },
      settings: { muted: false }
    });

    audio.unlock();
    bus.emit({ type: "cue", payload: { name: "dice:roll" } });

    expect(playLog).toEqual(["/sounds/dice-shake-1.mp3"]);

    howlInstances[0]._trigger("end");

    expect(playLog).toEqual([
      "/sounds/dice-shake-1.mp3",
      "/sounds/die-throw-1.mp3",
      "/sounds/die-throw-2.mp3"
    ]);
  });

  it("can overlap the throw before the shake fully ends without forcing shake rate", () => {
    vi.useFakeTimers();

    const bus = createEffectBus();
    const audio = createAudioManager({
      bus,
      theme: {
        "dice:roll": {
          leadIn: {
            variants: ["/sounds/dice-shake-1.mp3"],
            durationMsBySrc: {
              "/sounds/dice-shake-1.mp3": 200
            },
            overlapMs: 20
          },
          variants: [
            "/sounds/die-throw-1.mp3",
            "/sounds/die-throw-2.mp3"
          ],
          layers: 2
        }
      },
      settings: { muted: false }
    });

    audio.unlock();
    bus.emit({ type: "cue", payload: { name: "dice:roll" } });

    expect(playLog).toEqual(["/sounds/dice-shake-1.mp3"]);
    expect(howlInstances[0].rate).not.toHaveBeenCalled();

    vi.advanceTimersByTime(179);
    expect(playLog).toEqual(["/sounds/dice-shake-1.mp3"]);

    vi.advanceTimersByTime(1);
    expect(playLog).toEqual([
      "/sounds/dice-shake-1.mp3",
      "/sounds/die-throw-1.mp3",
      "/sounds/die-throw-2.mp3"
    ]);
  });

  it("staggered layered variants when configured", () => {
    vi.useFakeTimers();
    vi.spyOn(Math, "random").mockReturnValueOnce(0.4);

    const bus = createEffectBus();
    const audio = createAudioManager({
      bus,
      theme: {
        "dice:roll": {
          variants: [
            "/sounds/die-throw-1.mp3",
            "/sounds/die-throw-2.mp3",
            "/sounds/die-throw-3.mp3",
            "/sounds/die-throw-4.mp3"
          ],
          layers: 2,
          layerDelayMs: [0, 30]
        }
      },
      settings: { muted: false }
    });

    audio.unlock();
    bus.emit({ type: "cue", payload: { name: "dice:roll" } });

    expect(playLog).toHaveLength(1);
    vi.advanceTimersByTime(11);
    expect(playLog).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(playLog).toHaveLength(2);
  });

  it("applies per-play rate and volume randomization", () => {
    vi.spyOn(Math, "random").mockReturnValueOnce(0.5).mockReturnValueOnce(0.5);

    const bus = createEffectBus();
    const audio = createAudioManager({
      bus,
      theme: {
        "dice:roll": {
          variants: ["/sounds/dice_roll1.mp3"],
          shuffle: true,
          volume: 0.5,
          randomize: {
            rate: [0.98, 1.02],
            volume: [0.9, 1.0]
          }
        }
      },
      settings: { muted: false }
    });

    audio.unlock();
    bus.emit({ type: "cue", payload: { name: "dice:roll" } });

    const instance = howlInstances[0];
    expect(instance.rate).toHaveBeenCalledWith(1.0, 1);
    expect(instance.volume).toHaveBeenCalledWith(0.475, 1);
  });

  it("preloads each unique theme source once without playing", () => {
    const audio = createAudioManager({
      bus: createEffectBus(),
      theme: {
        one: { src: "/sounds/shared.mp3" },
        two: {
          variants: ["/sounds/shared.mp3", "/sounds/two.mp3"]
        },
        three: {
          leadIn: { src: "/sounds/lead.mp3" },
          src: "/sounds/three.mp3"
        }
      }
    });

    audio.preload();
    audio.preload();

    expect(Howl).toHaveBeenCalledTimes(4);
    expect(playLog).toEqual([]);
  });

  it("unloads cached Howl instances on destroy", () => {
    const bus = createEffectBus();
    const audio = createAudioManager({
      bus,
      theme: {
        "build:settlement": { src: "/sounds/build-settlement.mp3" },
        "build:road": { src: "/sounds/build-road.mp3" }
      },
      settings: { muted: false }
    });

    audio.unlock();
    bus.emit({ type: "cue", payload: { name: "build:settlement" } });
    bus.emit({ type: "cue", payload: { name: "build:road" } });

    audio.destroy();

    expect(howlInstances).toHaveLength(2);
    expect(howlInstances[0].unload).toHaveBeenCalledTimes(1);
    expect(howlInstances[1].unload).toHaveBeenCalledTimes(1);
  });
});
