import { describe, expect, it } from "vitest";
import { getHomeDemoLayoutOptions } from "../homeDemoLayout.js";
import { getBoardLayout } from "../../../game/board/boardLayout.js";

describe("homepage board layout", () => {
  // Wrong tier selection changes both the board clearance and placement anchors.
  it.each([
    [390, 844, 484, 390 / (7 * Math.sqrt(3)), 195, 378],
    [639, 900, 540, 540 / 11, 319.5, 406],
    [640, 900, 624, 640 / (7 * Math.sqrt(3)), 320, 394],
    [759, 900, 624, 624 / 11, 379.5, 394],
    [760, 900, 742, 760 / (7 * Math.sqrt(3)), 380, 450],
    [1440, 900, 742, 742 / 11, 720, 450],
  ])("sizes and centers the board at %d×%d", (width, height, playableHeight, size, x, y) => {
    const options = getHomeDemoLayoutOptions(width);
    const layout = getBoardLayout({ width, height, reservedUiHeight: options.reservedHeight });
    expect(layout.containerWidth).toBe(width);
    expect(layout.containerHeight).toBe(playableHeight);
    expect(layout.size).toBeCloseTo(size, 8);
    expect([layout.center[0], layout.center[1] + options.centerYOffset]).toEqual([x, y]);
  });

  it("changes tier on the same boundaries when resizing in either direction", () => {
    const widths = [390, 640, 760, 759, 639];
    expect(widths.map(getHomeDemoLayoutOptions)).toEqual([
      { reservedHeight: 360, centerYOffset: -44 },
      { reservedHeight: 276, centerYOffset: -56 },
      { reservedHeight: 158, centerYOffset: 0 },
      { reservedHeight: 276, centerYOffset: -56 },
      { reservedHeight: 360, centerYOffset: -44 },
    ]);
  });
});
