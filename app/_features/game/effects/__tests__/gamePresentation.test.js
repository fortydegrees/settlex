import { afterEach, describe, expect, it, vi } from "vitest";
import { gsap } from "gsap";
import { InternalEffectsEmitter } from "bgio-effects/dist/emitter/emitter";
import { createGamePresentation, syncGameVisibility } from "../gamePresentation";

const owned = [];
afterEach(() => { owned.splice(0).forEach((scope) => scope.destroy()); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
function presentation(hidden = () => false, emitCue) {
  const frames = new Map();
  let id = 0;
  const scope = createGamePresentation({
    isHidden: hidden,
    emitCue,
    requestFrame: (callback) => { frames.set(++id, callback); return id; },
    cancelFrame: (key) => frames.delete(key)
  });
  owned.push(scope);
  return { scope, frames };
}
function state(id, phase, queue = []) {
  return { ctx: { phase }, plugins: { effects: { data: { id, queue, duration: 2 } } } };
}

describe("live game background presentation", () => {
  it("reaches the latest discard state without waiting for a browser frame or replaying on return", () => {
    vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    const clock = vi.spyOn(performance, "now").mockReturnValue(0);
    const emitter = InternalEffectsEmitter({ updateStateAfterEffects: true });
    const initial = state("before", "roll");
    const latest = state("after", "discard", [{ type: "roll", payload: [3, 4], t: 0, endT: 1 }]);
    const rolls = [];
    emitter.on("roll", (dice) => rolls.push(dice));
    emitter.onUpdate(initial);
    emitter.onUpdate(latest);
    expect(emitter.state.get()).toBe(initial);
    const { scope } = presentation(() => true);
    const queue = { flush: () => emitter.flush(), clear: () => emitter.clear() };
    syncGameVisibility({ hidden: true, queue, presentation: scope });
    expect(emitter.state.get()).toBe(latest);
    expect(rolls).toEqual([[3, 4]]);
    clock.mockReturnValue(30_000);
    syncGameVisibility({ hidden: false, queue, presentation: scope });
    emitter.onRaf();
    expect(rolls).toHaveLength(1);
  });

  it("clears overdue queued events on return without starting old animations or sounds", () => {
    const queue = { flush: vi.fn(), clear: vi.fn() };
    const { scope } = presentation();
    syncGameVisibility({ hidden: false, queue, presentation: scope });
    expect(queue.clear).toHaveBeenCalledOnce();
    expect(queue.flush).not.toHaveBeenCalled();
  });

  it("finishes only owned animations, including cleanup and remaining cues", () => {
    const { scope } = presentation();
    const object = { value: 0 };
    const unrelated = gsap.to({ value: 0 }, { value: 1, duration: 20, paused: true });
    const cue = vi.fn();
    const complete = vi.fn();
    scope.run(() => { gsap.timeline({ onComplete: complete }).to(object, { value: 1, duration: 20 }).call(cue); });
    expect(object.value).toBe(0);
    scope.finish();
    expect(object.value).toBe(1);
    expect(cue).toHaveBeenCalledOnce();
    expect(complete).toHaveBeenCalledOnce();
    expect(unrelated.progress()).toBe(0);
    scope.finish();
    expect(cue).toHaveBeenCalledOnce();
    unrelated.kill();
  });

  it("settles newly received hidden effects immediately", () => {
    const { scope } = presentation(() => true);
    const complete = vi.fn();
    scope.run(() => { gsap.timeline({ onComplete: complete }).to({}, { duration: 20 }); });
    expect(complete).toHaveBeenCalledOnce();
  });

  it("drains deferred paint work on hide and prevents it from starting on resume", () => {
    let hidden = false;
    const { scope, frames } = presentation(() => hidden);
    const cue = vi.fn();
    const complete = vi.fn();
    scope.afterPaint(() => { cue(); gsap.timeline({ onComplete: complete }).to({}, { duration: 20 }); });
    hidden = true;
    scope.finish();
    expect(frames.size).toBe(0);
    expect(cue).toHaveBeenCalledOnce();
    expect(complete).toHaveBeenCalledOnce();
    scope.finish();
    expect(cue).toHaveBeenCalledOnce();
  });

  it("retires overdue active and deferred effects silently on return", () => {
    const cue = vi.fn();
    const complete = vi.fn();
    const { scope, frames } = presentation(() => false, cue);
    scope.run(() => {
      gsap.timeline({ onComplete: complete }).to({}, { duration: 20 })
        .call(() => scope.emitCue("late"));
    });
    const deferred = vi.fn();
    scope.afterPaint(deferred);
    syncGameVisibility({ hidden: false, queue: { clear: vi.fn() }, presentation: scope });
    expect(complete).toHaveBeenCalledOnce();
    expect(cue).not.toHaveBeenCalled();
    expect(deferred).not.toHaveBeenCalled();
    expect(frames.size).toBe(0);
  });

  it("preserves normal foreground timing and cancels deferred work on unmount", () => {
    const { scope, frames } = presentation();
    const complete = vi.fn();
    scope.run(() => { gsap.timeline({ onComplete: complete }).to({}, { duration: 20 }); });
    const deferred = vi.fn();
    scope.afterPaint(deferred);
    expect(complete).not.toHaveBeenCalled();
    scope.destroy();
    expect(frames.size).toBe(0);
    expect(deferred).not.toHaveBeenCalled();
    expect(complete).not.toHaveBeenCalled();
  });
});
