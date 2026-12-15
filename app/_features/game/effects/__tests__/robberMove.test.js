import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { gsap } from "gsap";
import { createRobberMoveRunner } from "../robberMove";

let reduceMotion = false;

beforeEach(() => {
  reduceMotion = false;
  vi.stubGlobal("document", {
    createElement: () => makeElement(),
    querySelector: () => null,
    hidden: false
  });
  vi.stubGlobal("window", {
    matchMedia: () => ({ matches: reduceMotion })
  });
});

afterEach(() => {
  gsap.globalTimeline.clear();
  vi.unstubAllGlobals();
});

function makeElement() {
  // Only the DOM boundary is substituted; real GSAP animates these props.
  return {
    x: 0,
    y: 0,
    scale: 1,
    scaleX: 1,
    scaleY: 1,
    rotate: 0,
    transformOrigin: "",
    opacity: 1,
    children: [],
    style: {},
    remove: vi.fn(),
    appendChild(child) {
      this.children.push(child);
      return child;
    }
  };
}

const tiles = [
  { coordinate: [0, 0, 0], tile: { id: 1, nodes: {} } },
  { coordinate: [2, -2, 0], tile: { id: 2, nodes: {} } }
];

function makeRunner(options = {}) {
  const layer = makeElement();
  const emitCue = vi.fn();
  const run = createRobberMoveRunner({
    getLayerEl: () => layer,
    getLayout: () => ({ size: 40, center: [200, 200] }),
    getTiles: () => tiles,
    viewerPlayerId: "0",
    afterPaint: (callback) => callback(),
    emitCue,
    themeId: "classic",
    ...options
  });
  return { run, layer, emitCue };
}

const opponentMove = { actorId: "1", fromTileId: 1, toTileId: 2 };

function hopTimeline(layer) {
  const [image] = layer.children[0].children.slice(1);
  return gsap.getTweensOf(image)[0].parent.pause();
}

describe("robber move sound", () => {
  it("lands the thud on the squash frame, not at lift-off", () => {
    const { run, layer, emitCue } = makeRunner();
    run(opponentMove);
    const timeline = hopTimeline(layer);

    timeline.seek(0.9, false);
    expect(emitCue).not.toHaveBeenCalled();

    timeline.seek(0.95, false);
    expect(emitCue).toHaveBeenCalledTimes(1);
    expect(emitCue).toHaveBeenCalledWith("robber:land");
  });

  it("plays the viewer-specific landing cue the caller resolves", () => {
    const getLandingCueName = vi.fn(() => "robber:land:you");
    const { run, layer, emitCue } = makeRunner({ getLandingCueName });
    run(opponentMove);
    hopTimeline(layer).progress(1);

    expect(getLandingCueName).toHaveBeenCalledWith(opponentMove);
    expect(emitCue).toHaveBeenCalledWith("robber:land:you");
  });

  it("still sounds immediately when reduced motion skips the hop", () => {
    reduceMotion = true;
    const { run, layer, emitCue } = makeRunner();
    run(opponentMove);

    expect(layer.children).toHaveLength(0);
    expect(emitCue).toHaveBeenCalledOnce();
    expect(emitCue).toHaveBeenCalledWith("robber:land");
  });

  it("leaves the mover's own landing to the board", () => {
    const { run, emitCue } = makeRunner();
    run({ ...opponentMove, actorId: "0" });

    expect(emitCue).not.toHaveBeenCalled();
  });

  it("plays the hop and sound for the mover when the move was forced", () => {
    const { run, layer, emitCue } = makeRunner();
    run({ ...opponentMove, actorId: "0", forced: true });
    hopTimeline(layer).progress(1);

    expect(emitCue).toHaveBeenCalledOnce();
  });
});

describe("robber landing report", () => {
  it.each(["finish", "interrupt"])("takes over a lifted robber without a second piece on %s", (action) => {
    const afterPaint = vi.fn();
    const { run, layer, emitCue } = makeRunner({ afterPaint });
    const board = new Set();
    layer.parentElement = {
      setAttribute: name => board.add(name),
      removeAttribute: name => board.delete(name)
    };
    layer.getBoundingClientRect = () => ({ left: 0, top: 0 });
    const source = {
      hasAttribute: name => name === "data-robber-pending",
      getBoundingClientRect: () => ({ left: 0, top: 0, bottom: 40, width: 40, height: 40 }),
      querySelector: () => ({
        getBoundingClientRect: () => ({ bottom: 20, width: 42, height: 42 })
      })
    };
    document.querySelector = selector => selector.includes('"1"') ? source : null;
    run(opponentMove);
    expect(afterPaint).not.toHaveBeenCalled();
    const hop = hopTimeline(layer);
    const [wrapper] = layer.children;
    const image = wrapper.children[1];
    expect(image.y).toBeCloseTo(-40 / 3);
    expect(image.scale).toBeCloseTo(1.05);
    expect(board.has("data-robber-in-flight")).toBe(true);
    if (action === "finish") hop.progress(1);
    else hop.kill();
    expect(board.size).toBe(0);
    expect(wrapper.remove).toHaveBeenCalledOnce();
    expect(emitCue).toHaveBeenCalledTimes(action === "finish" ? 1 : 0);
  });

  it("reports the landing on the squash frame, together with the thud", () => {
    const onLanded = vi.fn();
    const { run, layer } = makeRunner({ onLanded });
    run(opponentMove);
    const timeline = hopTimeline(layer);

    timeline.seek(0.9, false);
    expect(onLanded).not.toHaveBeenCalled();
    timeline.seek(0.95, false);
    expect(onLanded).toHaveBeenCalledOnce();
  });

  it("reports at once when there is no hop for this viewer to watch", () => {
    const onLanded = vi.fn();
    const { run } = makeRunner({ onLanded });
    run({ ...opponentMove, actorId: "0" });
    expect(onLanded).toHaveBeenCalledOnce();

    reduceMotion = true;
    run(opponentMove);
    expect(onLanded).toHaveBeenCalledTimes(2);
  });
});
