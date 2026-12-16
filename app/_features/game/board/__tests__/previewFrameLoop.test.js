import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPreviewFrameLoop } from "../previewFrameLoop";

describe("placement preview frames", () => {
  let frames;
  let id;
  beforeEach(() => {
    frames = new Map();
    id = 0;
    vi.stubGlobal("requestAnimationFrame", callback => {
      frames.set(++id, callback);
      return id;
    });
    vi.stubGlobal("cancelAnimationFrame", handle => frames.delete(handle));
  });
  afterEach(() => vi.unstubAllGlobals());

  function paint(time) {
    const callbacks = Array.from(frames.values());
    frames.clear();
    callbacks.forEach(callback => callback(time));
  }

  it("coalesces input, keeps moving until settled, then wakes without integrating idle time", () => {
    const steps = [];
    const loop = createPreviewFrameLoop((time, previous) => {
      steps.push(time - previous);
      return steps.length < 2;
    });
    loop.wake();
    loop.wake();
    paint(20);
    loop.wake();
    paint(36);
    expect(frames.size).toBe(0);
    paint(52);
    loop.wake(5000);
    paint(5016);
    expect(steps).toEqual([0, 16, 16]);
    expect(frames.size).toBe(0);
  });

  it("drops the pending animation when a placement closes or the camera changes", () => {
    let steps = 0;
    const loop = createPreviewFrameLoop(() => { steps += 1; return true; });
    loop.wake();
    paint(20);
    loop.stop();
    paint(36);
    expect(steps).toBe(1);
    expect(frames.size).toBe(0);
  });
});
