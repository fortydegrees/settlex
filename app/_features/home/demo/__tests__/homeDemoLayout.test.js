import { describe, expect, it } from "vitest";
import { getHomeDemoLayoutOptions } from "../homeDemoLayout.js";
import { getBoardLayout } from "../../../game/board/boardLayout.js";

describe("homepage board layout", () => {
  it.each([
    // Viewport, bottom of the header, space occupied by the dock.
    [320, 568, 112, 234],
    [390, 844, 112, 234],
    [539, 720, 112, 234],
    [540, 320, 112, 82],
    [639, 800, 112, 82],
    [640, 900, 128, 90],
    [667, 375, 128, 90],
    [760, 850, 128, 90],
    [767, 850, 128, 90],
    [768, 850, 76, 90],
    [1024, 768, 76, 96],
    [1440, 900, 76, 96],
  ])("fits the island and its ports between header and buttons at %d×%d", (width, height, header, dock) => {
    const { reservedHeight, centerYOffset } = getHomeDemoLayoutOptions(width);
    const layout = getBoardLayout({ width, height, reservedUiHeight: reservedHeight });
    const y = layout.center[1] + centerYOffset;
    const halfIsland = 4.9 * layout.size;
    expect(layout.size).toBeGreaterThan(0);
    expect(y - halfIsland).toBeGreaterThan(header);
    expect(y + halfIsland).toBeLessThan(height - dock);
    expect(Math.abs(y - (header + height - dock) / 2)).toBeLessThan(4);
  });
});
