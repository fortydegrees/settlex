import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createBoardMomentum } from "../boardMomentum";

describe("board momentum", () => {
  let frames, effectLayer, board, camera, ref, pan, time;
  function advance(dt = 16) {
    time += dt;
    const due = [...frames.values()];
    frames.clear();
    due.forEach(fn => fn(time));
  }
  function event(type, x, y) {
    return { type, clientX: x, clientY: y, timeStamp: time };
  }
  function drag(dx = 20, dy = 0, hold = 0) {
    pan.onPanningStart(ref, event("mousedown", 0, 0));
    for (let i = 1; i <= 3; i++) {
      advance();
      ref.state.positionX += dx;
      ref.state.positionY += dy;
      pan.onPanning(ref, event("mousemove", i * dx, i * dy));
    }
    time += hold;
    pan.onPanningStop(ref, event("mouseup", dx * 3, dy * 3));
  }
  beforeEach(() => {
    time = 0;
    frames = new Map();
    let id = 0;
    vi.stubGlobal("requestAnimationFrame", fn => { frames.set(++id, fn); return id; });
    vi.stubGlobal("cancelAnimationFrame", key => frames.delete(key));
    vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
    effectLayer = { childElementCount: 0 };
    vi.stubGlobal("document", { hidden: false });
    const state = { positionX: 0, positionY: 0, scale: 1 };
    const viewport = { left: 0, top: 0, right: 1000, bottom: 800 };
    board = { dataset: { placementPreview: "idle" } };
    const shore = { getBoundingClientRect: () => ({
      left: 400 + state.positionX, right: 800 + state.positionX,
      top: 300 + state.positionY, bottom: 500 + state.positionY
    }) };
    ref = { state, setTransform(x, y) { Object.assign(state, { positionX: x, positionY: y }); },
      instance: { wrapperComponent: { getBoundingClientRect: () => viewport },
        contentComponent: { querySelector: () => shore },
        bounds: { minPositionX: -500, maxPositionX: 500, minPositionY: -200, maxPositionY: 500 } } };
    camera = createBoardMomentum({ boardRef: { current: board }, effectLayerRef: { current: effectLayer } });
    pan = camera.transformProps;
  });
  afterEach(() => vi.unstubAllGlobals());

  it("glides at normal zoom, reflects at the visible shore, and settles", () => {
    drag(25, 4);
    const xs = [], ys = [];
    for (let i = 0; i < 300; i++) { advance(); xs.push(ref.state.positionX); ys.push(ref.state.positionY); }
    expect(Math.max(...xs)).toBeGreaterThan(190);
    expect(Math.max(...xs)).toBeLessThanOrEqual(200);
    expect(xs.at(-1)).toBeLessThan(Math.max(...xs) - 15);
    expect(ys.at(-1)).toBeGreaterThan(12);
    expect(ys.every((y, i) => i === 0 || y >= ys[i - 1])).toBe(true);
    expect(frames.size).toBe(0);
  });

  it("a pause before release or a pinch produces no throw", () => {
    drag(25, 0, 150);
    expect(frames.size).toBe(0);
    pan.onPanningStart(ref, event("mousedown", 0, 0));
    advance(); pan.onPanning(ref, event("mousemove", 50, 0));
    pan.onPinchingStart(ref);
    pan.onPanningStop(ref, event("mouseup", 50, 0));
    expect(frames.size).toBe(0);
  });

  it("keeps the shoreline at the window edge when the game updates during a drag", () => {
    pan.onPanningStart(ref, event("mousedown", 10, 50));
    const walls = ref.instance.bounds;
    // RZPP reinstates its configured bounds whenever new game props arrive.
    ref.instance.bounds = { ...walls, maxPositionX: 500 };
    ref.state.positionX = 300;
    advance();
    pan.onPanning(ref, event("mousemove", 310, 50));
    expect(ref.state.positionX).toBe(200);
    expect(ref.instance.bounds.maxPositionX).toBe(200);
  });

  it("a fresh grab catches the board on the current frame", () => {
    drag(); advance(); advance();
    const caught = ref.state.positionX;
    pan.onPanningStart(ref, event("mousedown", 200, 40));
    advance(); expect(ref.state.positionX).toBe(caught);
    expect(frames.size).toBe(0);
  });

  it("holds the camera for overlapping payouts and releases after the final card", () => {
    drag(); expect(frames.size).toBe(1);
    const atSnapshot = ref.state.positionX;
    effectLayer.childElementCount = 2;
    advance();
    expect(ref.state.positionX).toBe(atSnapshot);
    expect(frames.size).toBe(0);
    effectLayer.childElementCount--;
    drag(); expect(frames.size).toBe(0);
    effectLayer.childElementCount--;
    drag(); expect(frames.size).toBe(1);
  });

  it("carries a one-finger drag when touch samples straddle the release window", () => {
    const touch = (type, x) => {
      const point = { clientX: x, clientY: 100 };
      return { type, timeStamp: time, touches: type === "touchend" ? [] : [point], changedTouches: [point] };
    };
    pan.onPanningStart(ref, touch("touchstart", 0));
    advance(60);
    pan.onPanning(ref, touch("touchmove", 12));
    advance(60);
    pan.onPanning(ref, touch("touchmove", 24));
    ref.state.positionX = 24;
    advance(40);
    pan.onPanningStop(ref, touch("touchend", 24));
    advance();
    expect(ref.state.positionX).toBeGreaterThan(24);
  });

  it("a tap with slight release jitter never launches the camera", () => {
    pan.onPanningStart(ref, event("mousedown", 20, 70));
    advance(30);
    pan.onPanningStop(ref, event("mouseup", 22, 70));
    expect(frames.size).toBe(0);
  });

  it("keeps a placement target still if a piece is picked up during a glide", () => {
    drag(); advance();
    const target = ref.state.positionX;
    board.dataset.placementPreview = "active";
    advance();
    expect(ref.state.positionX).toBe(target);
    expect(frames.size).toBe(0);
    drag();
    expect(frames.size).toBe(0);
  });

  it("cancels the active frame when leaving the game screen", () => {
    const viewport = new EventTarget();
    viewport.matchMedia = () => Object.assign(new EventTarget(), { matches: false });
    vi.stubGlobal("window", viewport);
    vi.stubGlobal("document", Object.assign(new EventTarget(), { hidden: false }));
    const detach = camera.attach();
    drag();
    expect(frames.size).toBe(1);
    const positionBeforeExit = ref.state.positionX;
    detach();
    advance();
    expect(frames.size).toBe(0);
    expect(ref.state.positionX).toBe(positionBeforeExit);
  });

  it("honours reduced motion", () => {
    window.matchMedia = () => ({ matches: true });
    drag(); expect(frames.size).toBe(0);
  });
});
