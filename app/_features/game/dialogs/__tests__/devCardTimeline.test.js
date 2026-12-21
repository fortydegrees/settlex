import { describe, expect, it } from "vitest";
import { layoutDevCards } from "../devCardTimeline";

const position = turn => (turn - 1) / 76;
const purchases = turns => turns.map((turn, eventIndex) => ({ turn, eventIndex }));

describe("development card timeline", () => {
  it("centres a same-turn fan on the turn, keeping both draws separately reachable", () => {
    const cards = purchases([1, 45, 45, 77]);
    const [[first, left, right, last]] = layoutDevCards(cards, 530, position);
    expect(first.x).toBe(0);
    expect(last.x).toBe(530);
    expect((left.x + right.x) / 2).toBeCloseTo(530 * position(45));
    expect(left.x).toBeLessThan(right.x);
    expect(left.angle).toBeLessThan(0);
    expect(right.angle).toBeGreaterThan(0);
    expect([left.card.eventIndex, right.card.eventIndex]).toEqual([1, 2]);
  });

  it("moves neighbouring turns apart without fanning them or moving isolated buys", () => {
    const cards = purchases([20, 49, 50, 51, 72]);
    const [[early, a, b, c, late]] = layoutDevCards(cards, 530, position);
    expect(early.x).toBeCloseTo(530 * position(20));
    expect(late.x).toBeCloseTo(530 * position(72));
    expect(a.x).toBeLessThan(530 * position(49));
    expect(c.x).toBeGreaterThan(530 * position(51));
    expect([a.angle, b.angle, c.angle]).toEqual([0, 0, 0]);
  });

  it("wraps a dense run on small screens before it displaces the first purchase by many turns", () => {
    const cards = purchases([45, 45, 49, 57, 63, 65, 67, 67, 69]);
    expect(layoutDevCards(cards, 530, position)).toHaveLength(1);
    const lanes = layoutDevCards(cards, 204, position);
    expect(lanes.length).toBeGreaterThan(1);
    expect(lanes.flat().map(draw => draw.card)).toEqual(cards);
    expect(lanes[0][0].x).toBeGreaterThan(204 * position(37));
    for (const turn of [45, 67]) {
      expect(lanes.filter(row => row.some(draw => draw.card.turn === turn))).toHaveLength(1);
    }
  });

  it.each([204, 274, 530])("keeps a full deck in purchase order and within a %ipx ruler", width => {
    const cards = purchases(Array.from({ length: 25 }, (_, i) => 1 + i * 3));
    const lanes = layoutDevCards(cards, width, position);
    expect(lanes.flat().map(draw => draw.card)).toEqual(cards);
    for (const lane of lanes) {
      expect(lane[0].x).toBeGreaterThanOrEqual(0);
      expect(lane.at(-1).x).toBeLessThanOrEqual(width);
      for (let i = 1; i < lane.length; i++) expect(lane[i].x).toBeGreaterThan(lane[i - 1].x);
    }
  });
});
