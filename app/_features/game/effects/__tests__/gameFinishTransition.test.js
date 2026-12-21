import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createEffectBus } from "../EffectBus";
import { createFinishCue, playGameFinishTransition, revealWinner, watchWinningCard } from "../gameFinishTransition";
import { registerEffects } from "../registry";

const burst = vi.hoisted(() => Object.assign(vi.fn(), { reset: vi.fn() }));
vi.mock("canvas-confetti", () => ({ default: { create: () => burst } }));

function piece(owner, key, left) {
  const attributes = new Map();
  let settle;
  const finished = new Promise(resolve => { settle = resolve; });
  return {
    dataset: { pieceOwner: owner, boardPiece: key },
    getBoundingClientRect: () => ({ left, top: 0, width: 20, height: 20 }),
    setAttribute: (name, value) => attributes.set(name, value),
    removeAttribute: name => attributes.delete(name),
    style: {
      setProperty: (name, value) => attributes.set(name, value),
      removeProperty: name => attributes.delete(name),
    },
    getAnimations: () => [{ animationName: "settlehex-winner-lift", finished }],
    settle,
    get delay() { return parseFloat(attributes.get("--winner-delay")); },
    get active() { return attributes.has("data-winner-wave"); },
    get shining() { return attributes.has("data-winner-avatar"); },
  };
}

describe("the live winner reveal", () => {
  let city, road, opponent, motion, bus, complete, play, cue, layer, avatar, canvas, sounds;
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
    motion = new EventTarget();
    vi.stubGlobal("document", new EventTarget());
    vi.stubGlobal("window", { matchMedia: () => motion, innerWidth: 1000, innerHeight: 500 });
    cue = null;
    layer = { appendChild: vi.fn() };
    canvas = { setAttribute: vi.fn(), style: {}, remove: vi.fn() };
    document.createElement = () => canvas;
    avatar = piece("0", "", 90);
    avatar.dataset.seatAvatar = "0";
    city = piece("0", "node:4", 120);
    road = piece("0", "road:4,5", 90);
    opponent = piece("1", "node:6", 50);
    opponent.dataset.seatAvatar = "1";
    const board = {
      closest: () => ({ querySelectorAll: () => [opponent, avatar] }),
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 180, height: 20 }),
      querySelectorAll: () => [city, road, opponent],
    };
    bus = createEffectBus();
    sounds = [];
    bus.on("cue", event => sounds.push(event.payload));
    registerEffects({ bus, effects: { gameFinish: event => revealWinner(board, event, cue, layer) } });
    complete = vi.fn();
    play = (overrides = {}) => playGameFinishTransition({
      bus, winnerId: 0, reason: "victoryPoints", onComplete: complete,
      gameLog: [{ type: "build:city", data: { nodeId: 4 }, actorId: "0" }, { type: "game:over" }],
      ...overrides,
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it.each([
    ["city", true, "game:win"],
    ["settlement", false, "game:lose"],
  ])("gives the finished %s a quiet beat before starting the music and lift together", (build, isWinner, sound) => {
    cue = createFinishCue({ bus, isWinner });
    // The sound is known while the piece is still in flight.
    vi.advanceTimersByTime(650);
    const cancel = play({ gameLog: [
      { type: `build:${build}`, data: { nodeId: 4 }, actorId: "0" }, { type: "game:over" },
    ] });
    vi.advanceTimersByTime(499);
    expect(sounds).toEqual([]);
    expect(city.active || road.active || avatar.shining).toBe(false);
    vi.advanceTimersByTime(1);
    expect(sounds.map(s => s.name)).toEqual([sound]);
    expect(city.active).toBe(true);
    expect(complete).not.toHaveBeenCalled();
    cancel();
  });

  it("cancels both the sound and the lift when leaving during the pause", async () => {
    cue = createFinishCue({ bus, isWinner: true });
    const cancel = play();
    vi.advanceTimersByTime(200);
    cancel();
    await vi.runAllTimersAsync();
    expect(sounds).toEqual([]);
    expect(city.active || avatar.shining).toBe(false);
    expect(complete).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("starts at the winning city and reveals the controls only after the last winning piece lands", async () => {
    play();
    vi.advanceTimersByTime(500);
    expect(city.delay).toBe(0);
    expect(road.delay).toBeGreaterThan(0);
    expect(opponent.active).toBe(false);
    city.settle();
    await vi.advanceTimersByTimeAsync(700);
    expect(complete).not.toHaveBeenCalled();
    road.settle();
    await vi.advanceTimersByTimeAsync(0);
    expect(complete).toHaveBeenCalledOnce();
    expect(city.active || road.active).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("finds the winning road through an intervening award", () => {
    const cancel = play({ gameLog: [
      { type: "build:road", data: { edgeId: "4,5" }, actorId: 0 },
      { type: "award:longestRoad" }, { type: "game:over" },
    ] });
    vi.advanceTimersByTime(500);
    expect(road.delay).toBe(0);
    expect(city.delay).toBeGreaterThan(0);
    cancel();
  });

  it("keeps the burst on the delayed chime and lets the paper fall behind Results", async () => {
    cue = createFinishCue({ bus, isWinner: true });
    play();
    vi.advanceTimersByTime(500);
    city.settle();
    road.settle();
    await vi.advanceTimersByTimeAsync(1150);
    expect(avatar.shining).toBe(true);
    expect(opponent.shining).toBe(false);
    expect(burst).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(30);
    expect(burst).toHaveBeenCalledWith(expect.objectContaining({ origin: { x: 0.1, y: 0.02 } }));
    expect(complete).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(560);
    expect(avatar.shining).toBe(false);
    expect(city.active || road.active).toBe(false);
    expect(complete).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(800);
    expect(burst.reset).not.toHaveBeenCalled();
    expect(canvas.remove).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(500);
    expect(burst.reset).toHaveBeenCalledOnce();
    expect(canvas.remove).toHaveBeenCalledOnce();
    expect(complete).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each(["leave", "reduce", "hide"])("clears the remaining paper on %s without reopening Results", async action => {
    cue = createFinishCue({ bus, isWinner: true });
    const cancel = play();
    vi.advanceTimersByTime(500);
    city.settle();
    road.settle();
    await vi.advanceTimersByTimeAsync(1900);
    expect(complete).toHaveBeenCalledOnce();
    expect(canvas.remove).not.toHaveBeenCalled();
    if (action === "leave") cancel();
    if (action === "reduce") motion.dispatchEvent(new Event("change"));
    if (action === "hide") document.dispatchEvent(new Event("visibilitychange"));
    expect(canvas.remove).toHaveBeenCalledOnce();
    expect(burst.reset).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
    await vi.runAllTimersAsync();
    expect(complete).toHaveBeenCalledOnce();
  });

  it("skips the build pause on resignation and follows actual playback without repeating on hide", async () => {
    cue = createFinishCue({ bus, isWinner: true });
    play({ reason: "Resignation" });
    expect(sounds.map(s => s.name)).toEqual(["game:win"]);
    vi.advanceTimersByTime(260);
    sounds[0].onPlaybackStart(0);
    vi.advanceTimersByTime(1000);
    expect(avatar.shining).toBe(true);
    expect(burst).not.toHaveBeenCalled();
    vi.advanceTimersByTime(180);
    expect(burst).toHaveBeenCalledOnce();
    document.dispatchEvent(new Event("visibilitychange"));
    expect(avatar.shining).toBe(false);
    expect(canvas.remove).toHaveBeenCalledOnce();
    await vi.runAllTimersAsync();
    expect(complete).toHaveBeenCalledOnce();
    expect(sounds).toHaveLength(1);
  });

  it("lights the winner for a spectator without launching victory confetti", async () => {
    cue = createFinishCue({ bus, isWinner: false });
    play();
    vi.advanceTimersByTime(500);
    city.settle();
    road.settle();
    await vi.advanceTimersByTimeAsync(1200);
    expect(avatar.shining).toBe(true);
    await vi.advanceTimersByTimeAsync(600);
    expect(complete).toHaveBeenCalledOnce();
    expect(burst).not.toHaveBeenCalled();
  });

  it("cancels the pending shine and chime when leaving the match", async () => {
    cue = createFinishCue({ bus, isWinner: true });
    const cancel = play();
    vi.advanceTimersByTime(1470);
    cancel();
    expect(avatar.shining).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
    await vi.runAllTimersAsync();
    expect(burst).not.toHaveBeenCalled();
    expect(complete).not.toHaveBeenCalled();
  });

  it("leaves the same beat after a live card lands without treating an older build as the origin", () => {
    cue = createFinishCue({ bus, isWinner: true });
    const cancel = play({ afterCard: true, gameLog: [
      { type: "build:city", data: { nodeId: 4 }, actorId: "0" },
      { type: "dev:buy", actorId: "0" }, { type: "game:over" },
    ] });
    vi.advanceTimersByTime(499);
    expect(sounds).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(sounds.map(sound => sound.name)).toEqual(["game:win"]);
    expect(road.delay).toBeLessThan(city.delay);
    cancel();
  });

  it("ignores earlier builds on resignation and cleans up silently on unmount", async () => {
    const cancel = play({ reason: "Resignation" });
    expect(road.delay).toBeLessThan(city.delay);
    cancel();
    city.settle();
    road.settle();
    await vi.runAllTimersAsync();
    expect(complete).not.toHaveBeenCalled();
    expect(city.active || road.active).toBe(false);
  });

  it("releases an interrupted final card once, including a tab already hidden at game over", () => {
    watchWinningCard(complete);
    document.hidden = true;
    document.dispatchEvent(new Event("visibilitychange"));
    expect(complete).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
    const hidden = vi.fn();
    watchWinningCard(hidden);
    expect(hidden).toHaveBeenCalledOnce();
    document.hidden = false;
    document.dispatchEvent(new Event("visibilitychange"));
    expect(complete).toHaveBeenCalledOnce();
    expect(hidden).toHaveBeenCalledOnce();
  });

  it("only releases a stalled card if the landing has not already finished", () => {
    const landed = vi.fn();
    const cancel = watchWinningCard(landed);
    cancel();
    watchWinningCard(complete);
    vi.advanceTimersByTime(4000);
    expect(complete).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(complete).toHaveBeenCalledOnce();
    expect(landed).not.toHaveBeenCalled();
  });

  it("skips the wait if hidden, reduced, drawn or the winner has no pieces", () => {
    document.hidden = true;
    play();
    document.hidden = false;
    motion.matches = true;
    play();
    motion.matches = false;
    play({ winnerId: null });
    play({ winnerId: "absent" });
    expect(complete).toHaveBeenCalledTimes(4);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("settles immediately on visibility or motion changes, without a second reveal", async () => {
    cue = createFinishCue({ bus, isWinner: true });
    play();
    document.dispatchEvent(new Event("visibilitychange"));
    expect(complete).toHaveBeenCalledOnce();
    expect(city.active || road.active).toBe(false);
    play();
    motion.dispatchEvent(new Event("change"));
    expect(complete).toHaveBeenCalledTimes(2);
    city.settle();
    road.settle();
    await vi.runAllTimersAsync();
    expect(complete).toHaveBeenCalledTimes(2);
    expect(sounds).toHaveLength(1);
  });

  it("still shows the result if the browser never completes the animation", () => {
    play();
    vi.runAllTimers();
    expect(complete).toHaveBeenCalledOnce();
    expect(city.active || road.active).toBe(false);
  });
});
