import { describe, expect, it } from "vitest";
import { changeOpening, clearPreview, corners, openingLog, remaining, roadsFrom, startOpening, topology } from "../opening";
import { checkPosition, closestTarget, fit, focusOn, H, home, roadTargets, spotAt, spots, toggleZoomAt, turnRoads, W, zoomAt } from "../map";

const act = (state, type, value, now = 0) => changeOpening(state, { type, value, now });
const corner = corners.find(id => roadsFrom(id).length === 3);
const [first, second] = roadsFrom(corner);

describe("opening practice", () => {
  it("offers a full hand and charges for a legal road only on confirmation", () => {
    const sample = act(startOpening(), "scene", "hand");
    expect(sample.stage).toBe("road");
    const player = sample.hand.playerStateById["0"];
    expect(new Set(player.resources).size).toBe(5);
    expect(new Set(player.devCards).size).toBeGreaterThan(1);
    expect(turnRoads.length).toBeGreaterThan(1);
    expect(act(sample, "edge", Object.keys(sample.hand.roadsByEdgeId)[0])).toBe(sample);
    for (const target of turnRoads) {
      expect(closestTarget(turnRoads, target, .45)).toBe(target.id);
      const preview = act(sample, "edge", target.id);
      expect(openingLog(preview)).toEqual([]);
      expect(act(preview, "back")).toEqual(sample);
      const built = act(preview, "confirm");
      const after = built.hand.playerStateById["0"];
      expect(built.hand.roadsByEdgeId[target.id]).toBe("0");
      expect(after.roadsRemaining).toBe(player.roadsRemaining - 1);
      expect(after.resources.length).toBe(player.resources.length - 2);
      expect(after.devCards).toEqual(player.devCards);
      expect(openingLog(built)).toMatchObject([{ phase: "main", type: "build:road", data: { edgeId: target.id } }]);
      expect(act(built, "confirm")).toBe(built);
      expect(act(built, "restart")).toEqual(sample);
      expect(sample.hand.roadsByEdgeId[target.id]).toBeUndefined();
    }
    expect(act(sample, "scene", "opening")).toEqual(startOpening());
  });

  it("uses the turn clock for a full hand and keeps the preset when timing out", () => {
    const hand = act(startOpening("dock", "standard"), "scene", "hand");
    expect(remaining(hand, 0)).toBe(45);
    const fast = act(hand, "timer", "fast", 1000);
    expect(remaining(fast, 1000)).toBe(25);
    const selected = act(fast, "edge", turnRoads[0].id, 2100);
    expect(act(selected, "confirm", null, 26000)).toBe(selected);
    expect(clearPreview(selected)).toEqual(fast);
  });

  it.each(["dock", "nearby", "pair", "instant"])("logs only committed %s pieces, including corner zero", method => {
    let state = act(startOpening(method), "node", 0);
    if (state.stage === "settlement") {
      expect(openingLog(state)).toEqual([]);
      state = act(state, "confirm");
    }
    const expected = method === "pair" ? 0 : 1;
    expect(openingLog(state)).toHaveLength(expected);
    const edge = roadsFrom(0)[0];
    state = act(state, "edge", edge);
    if (method !== "instant") {
      expect(openingLog(state)).toHaveLength(expected);
      state = act(state, "confirm");
    }
    expect(openingLog(state)).toMatchObject([
      { type: "build:settlement", data: { nodeId: 0 } },
      { type: "build:road", data: { edgeId: edge } },
    ]);
    expect(openingLog(act(state, "restart"))).toEqual([]);
  });

  it("uses the duel board and every starting road leaves its chosen corner", () => {
    expect(corners).toHaveLength(54);
    for (const spot of spots) {
      const choices = roadTargets(spot.id);
      expect([2, 3]).toContain(choices.length);
      expect(closestTarget(choices, spot, .45, spot)).toBeUndefined();
      expect(closestTarget(spots, spot, .45)).toBe(spot.id);
      for (const target of choices) {
        expect(topology.edgeNodes[target.id]).toContain(spot.id);
        expect(closestTarget(choices, target, .45, spot)).toBe(target.id);
      }
    }
    expect(spotAt(0).land.length).toBeGreaterThan(0);
  });

  it.each(["dock", "nearby"])("allows reselecting and clearing each preview in %s", method => {
    const initial = startOpening(method);
    expect(act(initial, "confirm")).toEqual(initial);
    const preview = act(act(initial, "node", 1), "node", corner);
    expect(preview).toMatchObject({ stage: "settlement", node: corner });
    expect(act(preview, "back")).toEqual(initial);
    const road = act(preview, "confirm", null, 100);
    expect(road).toMatchObject({ stage: "road", node: corner, edge: null });
    expect(act(road, "confirm")).toEqual(road);
    expect(act(road, "edge", "100,101")).toEqual(road);
    expect(act(road, "node", 4)).toEqual(road);
    const selected = act(act(road, "edge", first), "edge", second);
    expect(act(selected, "back")).toEqual(road);
    expect(act(selected, "confirm")).toMatchObject({ stage: "complete", node: corner, edge: second });
  });

  it("lets a pair be replanned until both pieces are accepted", () => {
    const initial = startOpening("pair", "fast");
    const site = act(initial, "node", corner, 8000);
    expect(remaining(site, 8000)).toBe(28);
    expect(act(site, "confirm")).toEqual(site);
    const plan = act(site, "edge", first);
    expect(act(plan, "back")).toEqual(initial);
    expect(clearPreview(plan)).toEqual(initial);
    const done = act(plan, "confirm", null, 9500);
    expect(done.stage).toBe("complete");
    expect(remaining(done, 50000)).toBe(27);
    expect(clearPreview(done)).toEqual(done);
    expect(act(done, "back")).toEqual(done);
    expect(act(done, "method", "dock", 6000)).toEqual(startOpening("dock", "fast", 6000));
  });

  it("places immediately only in the instant comparison", () => {
    const site = act(startOpening("instant"), "node", corner);
    expect(site.stage).toBe("road");
    expect(act(site, "edge", first).stage).toBe("complete");
    expect(act(site, "restart")).toEqual(startOpening("instant"));
  });

  it.each([["standard", 60, 10], ["fast", 36, 6]])("uses the %s budgets and freezes on expiry", (timer, a, b) => {
    const initial = startOpening("dock", timer, 100);
    expect(remaining(initial, 100)).toBe(a);
    const site = act(initial, "node", corner, 400);
    const road = act(site, "confirm", null, 700);
    expect(remaining(road, 700)).toBe(b);
    const selected = act(road, "edge", first, 850);
    expect(remaining(selected, 700 + b * 1000)).toBe(0);
    expect(clearPreview(selected)).toEqual(road);
    expect(act(selected, "confirm", null, 700 + b * 1000)).toEqual(selected);
    expect(act(selected, "timer", "off", 90000)).toEqual(startOpening("dock", "off", 90000));
  });

  it.each([[390, 424], [415, 305]])("pans at fit on both axes, without losing the island at %i × %i", (width, height) => {
    const origin = { x: 0, y: 0 };
    const drag = { x: 54, y: -63 };
    const moved = zoomAt(home, origin, drag, 1, width, height);
    expect(moved).toEqual({ ...drag, zoom: 1 });
    expect(zoomAt(moved, drag, origin, 1, width, height)).toEqual(home);
    const limit = zoomAt(home, origin, { x: 800, y: -1000 }, 1, width, height);
    expect(limit.x).toBeLessThan(width / 2);
    expect(limit.y).toBeGreaterThan(-height / 2);
  });

  it("zooms around the tapped spot after panning and returns to the fitted board from any zoom", () => {
    const point = { x: 60, y: -44 };
    const start = { zoom: 1, x: 10, y: -16 };
    const zoomed = toggleZoomAt(start, point, 390, 400);
    expect(zoomed).toEqual({ zoom: 2, x: -40, y: 12 });
    expect(toggleZoomAt(zoomed, { x: -120, y: 70 }, 390, 400)).toEqual(home);
    expect(toggleZoomAt({ ...start, zoom: 1.25 }, point, 390, 400)).toEqual(home);
  });

  it("clamps zoom, keeping the board inside the camera on a reset", () => {
    const point = { x: 60, y: 70 };
    const view = zoomAt(home, point, point, 10, 390, 400);
    expect(view.zoom).toBe(3);
    expect(zoomAt(view, point, point, 0, 390, 400)).toMatchObject({ zoom: 1, x: 0, y: 0 });
  });

  it.each([[380, 486], [420, 312], [300, 248]])("keeps coastal roads and confirmations reachable at %i × %i", (width, height) => {
    for (const site of spots) {
      for (const view of [home, focusOn(site.id, width, height)]) {
        const scale = fit(width, height) * view.zoom;
        const left = (width - W * scale) / 2 + view.x;
        const top = (height - H * scale) / 2 + view.y;
        const frame = { width, height, scale, left, top };
        const within = (x, y, inset) => x >= inset && x <= width - inset && y >= inset && y <= height - inset;
        const tick = checkPosition(site, spots, null, frame);
        expect(within(tick.left, tick.top, 24)).toBe(true);
        const roads = roadTargets(site.id);
        for (const road of roads) {
          expect(within(left + scale * road.x, top + scale * road.y, 10)).toBe(true);
          const check = checkPosition(road, roads, site, frame);
          expect(within(check.left, check.top, 24)).toBe(true);
          for (const t of [site, ...roads]) {
            const distance = Math.hypot(check.left - left - scale * t.x, check.top - top - scale * t.y);
            expect(distance).toBeGreaterThan(28);
          }
        }
      }
    }
  });
});
