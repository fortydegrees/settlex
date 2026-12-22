import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createBoardTaps, createCommandTapGuard, toggleBoardZoom } from "../taps";

it("ignores a second tap that hits End Turn when the command changes underneath it", () => {
  const guard = createCommandTapGuard();
  const press = { timeStamp: 100, clientX: 140, clientY: 530, detail: 1 };
  expect(guard(press, false)).toBe(false);
  expect(guard({ ...press, timeStamp: 230, clientX: 143 }, true)).toBe(true);
  expect(guard({ ...press, timeStamp: 650 }, true)).toBe(false);
});

it("allows the first End Turn tap, a separate tap and keyboard activation without delay", () => {
  const guard = createCommandTapGuard();
  const press = { timeStamp: 10, clientX: 150, clientY: 530, detail: 1 };
  expect(guard(press, true)).toBe(false);
  expect(guard({ ...press, timeStamp: 30, clientX: 80 }, true)).toBe(false);
  expect(guard({ ...press, timeStamp: 40, clientX: 80, detail: 0 }, true)).toBe(false);
});

describe("study board gestures", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  const event = { clientX: 121, clientY: 284, pointerId: 1, isPrimary: true, timeStamp: 12 };
  it("defers a single choice and never spends one on double tap", () => {
    const zoom = vi.fn(),
      choose = vi.fn();
    const taps = createBoardTaps(zoom);
    taps.down(event);
    taps.up(event, choose);
    vi.advanceTimersByTime(90);
    taps.down(event);
    taps.up(event, choose);
    vi.runAllTimers();
    expect(choose).not.toHaveBeenCalled();
    expect(zoom).toHaveBeenCalledWith(121, 284);
    taps.down(event);
    taps.up(event, choose);
    vi.runAllTimers();
    expect(choose).toHaveBeenCalledTimes(1);
    expect(zoom).toHaveBeenCalledTimes(1);
  });
  it("ignores a drag even when it ends at its origin, a pinch and an interrupted tap", () => {
    const act = vi.fn(),
      taps = createBoardTaps(act);
    taps.down(event);
    taps.move({ ...event, clientX: 154 });
    taps.up(event, act);
    taps.down(event);
    taps.down({ ...event, isPrimary: false });
    taps.up(event, act);
    taps.down(event);
    taps.up(event, act);
    taps.cancel();
    vi.runAllTimers();
    expect(act).not.toHaveBeenCalled();
  });
  it("zooms around the pressed screen point and returns to fit without motion when reduced", () => {
    const camera = {
      instance: { transformState: { scale: 1, positionX: 11, positionY: 22 } },
      setTransform: vi.fn(),
    };
    toggleBoardZoom(camera, 111, 222, true);
    expect(camera.setTransform).toHaveBeenCalledWith(-89, -178, 2, 0);
    camera.instance.transformState.scale = 2;
    toggleBoardZoom(camera, 111, 222, true);
    expect(camera.setTransform).toHaveBeenLastCalledWith(0, 0, 1, 0);
  });
});
