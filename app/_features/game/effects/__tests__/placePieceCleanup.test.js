import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { gsap } from "gsap";
import { createGamePresentation } from "../gamePresentation";
import { createPieceHandoff, createPiecePlacementRunner } from "../placePiece";
import { getPlacementEffectDuration } from "../placePieceDefaults";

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
    xPercent: 0,
    y: 0,
    transformOrigin: "",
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
  ["city", 1, "a", 4],
  ["city", 1, "b", 4],
  ["road", "1,2", "a", 3]
];

describe("piece placement cleanup", () => {
  it.each(["a", "b", null])(
    "cues the lift and landing as the settlement becomes a city for viewer %s",
    (viewer) => {
      const layer = makeElement();
      const cue = vi.fn();
      const run = makeRunner(layer, { emitCue: cue, getViewerPlayerId: () => viewer });
      run({ id: 1, pieceType: "city", playerId: "a" });
      const timeline = placementTimeline(layer);
      const city = layer.children.find(el => el.style.backgroundImage?.includes("city_red"));
      const settlement = layer.children.find(el => el.style.backgroundImage?.includes("settlement_red"));
      expect(settlement.opacity).toBe(1);
      expect(city.opacity).toBe(0);
      const phases = new Set();
      for (let ms = 0; ms < timeline.duration() * 1000; ms += 5) {
        timeline.seek(ms / 1000, false);
        expect(Math.max(settlement.opacity, city.opacity)).toBeGreaterThanOrEqual(0.5);
        if (settlement.opacity > 0.8 && settlement.y < -1) {
          expect(cue.mock.calls).toEqual([["build:city:lift"]]);
          phases.add("lift");
        }
        if (settlement.opacity > 0.25 && city.opacity > 0.25) {
          expect(settlement.y).toBeCloseTo(city.y, 0);
          expect(city.y).toBeLessThan(-1);
          phases.add("change");
        }
        if (city.opacity === 1 && city.y < -1) phases.add("drop");
        if (city.opacity === 1 && city.y === 0) {
          expect(cue).toHaveBeenLastCalledWith("build:city");
          phases.add("land");
        } else {
          expect(cue).not.toHaveBeenCalledWith("build:city");
        }
        if (ms / 1000 >= getPlacementEffectDuration()) {
          expect(city.y).toBeCloseTo(0);
          expect(city).toMatchObject({ opacity: 1, scaleX: 1, scaleY: 1 });
        }
      }
      expect([...phases]).toEqual(["lift", "change", "drop", "land"]);
      timeline.progress(1);
      expect(cue.mock.calls).toEqual([["build:city:lift"], ["build:city"]]);
      expect(layer.children).toHaveLength(0);
    }
  );

  it("skips the lift when a hidden tab flushes both beats at once", () => {
    const layer = makeElement();
    const cue = vi.fn();
    const presentation = createGamePresentation({ emitCue: cue });
    const run = makeRunner(layer, { emitCue: presentation.emitCue, playWhileHidden: true });
    document.hidden = true;
    presentation.run(() => run({ id: 1, pieceType: "city", playerId: "a" }));
    expect(cue.mock.calls).toEqual([["build:city"]]);
    expect(layer.children).toHaveLength(0);
    presentation.destroy();
  });

  it("cancels the landing if the upgrade is interrupted after lift-off", () => {
    const layer = makeElement();
    const cue = vi.fn();
    const run = makeRunner(layer, { emitCue: cue });
    run({ id: 1, pieceType: "city", playerId: "a" });
    placementTimeline(layer).seek(0.15, false);
    run.cancelAll();
    expect(cue.mock.calls).toEqual([["build:city:lift"]]);
    expect(layer.children).toHaveLength(0);
  });

  it("keeps an upgrade still under reduced motion and releases it with one cue", () => {
    vi.stubGlobal("window", { matchMedia: () => ({ matches: true }) });
    const layer = makeElement();
    const cue = vi.fn();
    makeRunner(layer, { emitCue: cue })({ id: 1, pieceType: "city", playerId: "a" });
    const timeline = placementTimeline(layer);
    const city = layer.children.at(-1);
    const settlement = layer.children.at(-2);
    for (const t of [0.04, 0.16, 0.25, 0.36]) {
      timeline.seek(t, false);
      for (const piece of [settlement, city]) {
        expect(piece).toMatchObject({ xPercent: 0, y: 0, scaleX: 1, scaleY: 1 });
      }
    }
    timeline.progress(1);
    expect(cue.mock.calls).toEqual([["build:city"]]);
    expect(layer.children).toHaveLength(0);
  });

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

  it.each(placements)("keeps the landed %s at %s until its static replacement commits", (pieceType, id, playerId) => {
    const layer = makeElement();
    const handoff = createPieceHandoff();
    const run = makeRunner(layer, { handoff });
    run({ pieceType, id, playerId });
    const nodes = [...layer.children];
    placementTimeline(layer).totalProgress(1);
    const placed = new Map([["road:other", "road"]]);
    if (pieceType === "city") placed.set("node:1", "settlement");
    handoff.commit(placed);
    expect(layer.children).toEqual(nodes);
    placed.set(pieceType === "road" ? "road:1,2" : "node:1", pieceType);
    handoff.commit(placed);
    expect(layer.children).toHaveLength(0);
    handoff.clear();
    nodes.forEach((node) => expect(node.remove).toHaveBeenCalledOnce());
  });

  it("retires a settlement if a fast upgrade has already committed the city", () => {
    const layer = makeElement();
    const handoff = createPieceHandoff();
    const run = makeRunner(layer, { handoff });
    run({ id: 1, pieceType: "settlement", playerId: "a" });
    placementTimeline(layer).totalProgress(1);
    handoff.commit(new Map([["node:1", "city"]]));
    expect(layer.children).toHaveLength(0);
  });

  it("starts a follow-up only on the paint that replaces the landed road", () => {
    const layer = makeElement();
    const handoff = createPieceHandoff();
    const run = makeRunner(layer, { handoff });
    const commit = vi.fn(() => expect(layer.children).toHaveLength(0));
    const placed = new Map([["road:1,2", "road"]]);
    run({ pieceType: "road", id: "1,2" }, commit);
    handoff.commit(placed);
    placementTimeline(layer).totalProgress(1);
    handoff.commit(new Map([["road:2,3", "road"]]));
    expect(commit).not.toHaveBeenCalled();
    handoff.commit(placed);
    handoff.commit(placed);
    expect(commit).toHaveBeenCalledOnce();
  });

  it("discards a follow-up when the placement is interrupted or the board leaves", () => {
    const handoff = createPieceHandoff();
    const layer = makeElement();
    const run = makeRunner(layer, { handoff });
    const commit = vi.fn();
    run({ pieceType: "road", id: "1,2" }, commit);
    run.cancelAll();
    handoff.commit(new Map([["road:1,2", "road"]]));
    run({ pieceType: "road", id: "1,2" }, commit);
    placementTimeline(layer).totalProgress(1);
    handoff.clear();
    handoff.commit(new Map([["road:1,2", "road"]]));
    expect(commit).not.toHaveBeenCalled();
  });

  it("clears unfinished and landed pieces when leaving before the next board commit", () => {
    const layer = makeElement();
    const handoff = createPieceHandoff();
    const run = makeRunner(layer, { handoff });
    run({ id: 1, pieceType: "settlement", playerId: "a" });
    placementTimeline(layer).totalProgress(1);
    run({ id: "1,2", pieceType: "road", playerId: "a" });
    run.cancelAll();
    expect(layer.children).toHaveLength(3);
    handoff.clear();
    expect(layer.children).toHaveLength(0);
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
