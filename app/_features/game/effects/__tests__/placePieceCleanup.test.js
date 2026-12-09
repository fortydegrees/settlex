import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { gsap } from "gsap";
import { createGamePresentation } from "../gamePresentation";
import { createPiecePlacementRunner } from "../placePiece";

const runners = [];
beforeEach(() => {
  vi.stubGlobal("document", {
    createElement: () => makeElement(),
    hidden: false
  });
});
afterEach(() => {
  runners.splice(0).forEach((runner) => runner.cancelAll());
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function makeElement() {
  // Only the DOM boundary is substituted. Real GSAP animates these properties
  // and invokes its own completion/interruption callbacks.
  return {
    children: [],
    parentNode: null,
    y: 0,
    scale: 1,
    scaleX: 1,
    scaleY: 1,
    opacity: 1,
    remove: vi.fn(function remove() {
      if (!this.parentNode) return;
      const index = this.parentNode.children.indexOf(this);
      if (index >= 0) this.parentNode.children.splice(index, 1);
      this.parentNode = null;
    }),
    style: {},
    appendChild(child) {
      child.parentNode = this;
      this.children.push(child);
      return child;
    }
  };
}

function makeRunner(layerEl, options = {}) {
  const runner = createPiecePlacementRunner({
    getLayerEl: () => layerEl,
    getLayout: () => ({ containerWidth: 100, center: [0, 0], size: 10 }),
    getPlayerColor: () => "red",
    getTiles: () => [{
      coordinate: [0, 0, 0],
      tile: { edges: { NORTHEAST: [1, 2] }, id: "tile-0", nodes: { NORTH: 1 } }
    }],
    themeId: "classic",
    useBoardSpace: true,
    ...options
  });
  runners.push(runner);
  return runner;
}

function placementTimeline(layer) {
  return gsap.getTweensOf(layer.children)[0].parent.pause();
}

const placements = [
  ["settlement", 1, "a", 3],
  ["city", 1, "a", 3],
  ["city", 1, "b", 4],
  ["road", "1,2", "a", 3]
];

describe("piece placement cleanup", () => {
  it.each(placements)("releases interrupted %s nodes at %s for player %s", (pieceType, id, playerId, nodeCount) => {
    const layer = makeElement();
    const cue = vi.fn();
    const runner = makeRunner(layer, { emitCue: cue, getViewerPlayerId: () => "a" });
    runner({ id, pieceType, playerId });
    expect(layer.children).toHaveLength(nodeCount);
    const nodes = [...layer.children];
    const timeline = placementTimeline(layer);
    const kill = vi.spyOn(timeline, "kill");

    timeline.kill();

    expect(layer.children).toHaveLength(0);
    expect(cue).not.toHaveBeenCalled();
    runner.cancelAll();
    runner.cancelAll();
    expect(kill).toHaveBeenCalledOnce();
    nodes.forEach((node) => expect(node.remove).toHaveBeenCalledOnce());
  });

  it("completes normally with its cue and retires cleanup before later cancellation", () => {
    const layer = makeElement();
    const cue = vi.fn();
    const runner = makeRunner(layer, { emitCue: cue });
    runner({ id: 1, pieceType: "settlement", playerId: "a" });
    const nodes = [...layer.children];
    const timeline = placementTimeline(layer);
    const kill = vi.spyOn(timeline, "kill");

    timeline.totalProgress(1);

    expect(cue).toHaveBeenCalledOnce();
    expect(cue).toHaveBeenCalledWith("build:settlement");
    expect(layer.children).toHaveLength(0);
    runner.cancelAll();
    expect(kill).not.toHaveBeenCalled();
    nodes.forEach((node) => expect(node.remove).toHaveBeenCalledOnce());
  });

  it("hands each overlapping piece back to the static board on its own landing or interruption", () => {
    const layer = makeElement();
    const onPieceLanding = vi.fn();
    const run = makeRunner(layer, { onPieceLanding });
    run({ id: 1, pieceType: "settlement", playerId: "a" });
    const first = placementTimeline(layer);
    run({ id: "1,2", pieceType: "road", playerId: "a" });
    first.totalProgress(1);
    run.cancelAll();
    expect(onPieceLanding.mock.calls).toEqual([
      ["node:1", true], ["road:1,2", true], ["node:1", false], ["road:1,2", false],
    ]);
  });

  it("cancels only effects owned by the placement runner and tolerates repeated cancellation", () => {
    const layer = makeElement();
    const runnerA = makeRunner(layer);
    const runnerB = makeRunner(layer);
    runnerA({ id: 1, pieceType: "settlement", playerId: "a" });
    const nodesA = [...layer.children];
    runnerB({ id: 1, pieceType: "settlement", playerId: "b" });
    const nodesB = layer.children.slice(3);
    expect(layer.children).toHaveLength(6);

    runnerA.cancelAll();
    runnerA.cancelAll();

    expect(layer.children).toEqual(nodesB);
    nodesA.forEach((node) => expect(node.remove).toHaveBeenCalledOnce());
    runnerB.cancelAll();
    expect(layer.children).toHaveLength(0);
    nodesB.forEach((node) => expect(node.remove).toHaveBeenCalledOnce());
  });

  it("releases placement nodes when the live presentation owner is destroyed without playing cues", () => {
    const layer = makeElement();
    const cue = vi.fn();
    const runner = makeRunner(layer, { emitCue: cue });
    const presentation = createGamePresentation({ isHidden: () => false });
    try {
      presentation.run(() => runner({ id: 1, pieceType: "settlement", playerId: "a" }));
      expect(layer.children).toHaveLength(3);

      presentation.destroy();
      presentation.destroy();
      presentation.finish();

      expect(layer.children).toHaveLength(0);
      expect(cue).not.toHaveBeenCalled();
    } finally {
      presentation.destroy();
    }
  });
});
