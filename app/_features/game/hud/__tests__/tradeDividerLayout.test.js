import { describe, expect, it } from "vitest";
import { layoutTradeDivider } from "../tradeDividerLayout";

const give = (x, resource = "Ore") => ({ side: "give", x, resource });
const receive = (x, resource = "Wood") => ({ side: "receive", x, resource });
const width = 20;

describe("trade divider", () => {
  it("leaves an unbroken rule for an empty trade", () => {
    expect(layoutTradeDivider([], width)).toEqual([{ key: "rule-end", type: "rule", left: 0, width: 1 }]);
  });

  it("centers separated arrows on their tiles and leaves half an icon of glass on each side", () => {
    const pieces = layoutTradeDivider([receive(12), give(4)], width);
    expect(pieces.map(p => [p.type, p.left * width, p.width * width])).toEqual([
      ["rule", 0, 3], ["give", 3.5, 1], ["rule", 5, 6], ["receive", 11.5, 1], ["rule", 13, 7],
    ]);
  });

  it("shares one break when opposing arrows have the same center", () => {
    const pieces = layoutTradeDivider([receive(4), give(4), receive(12, "Sheep")], width);
    expect(pieces.map(p => p.type)).toEqual(["rule", "give", "receive", "rule", "receive", "rule"]);
    const [, red, green] = pieces;
    expect((green.left - red.left) * width).toBeCloseTo(1.125);
    expect((red.left + green.left + red.width) * width / 2).toBeCloseTo(4);
  });

  it("keeps crowded and wrapped tile centers in bounds without overlapping", () => {
    const pieces = layoutTradeDivider([give(.1), give(.1, "Brick"), receive(2), receive(19.9, "Sheep")], width);
    let end = 0;
    for (const p of pieces) {
      expect(p.left).toBeGreaterThanOrEqual(end - 1e-8);
      end = p.left + p.width;
    }
    expect(end).toBeLessThanOrEqual(1);
  });
});
