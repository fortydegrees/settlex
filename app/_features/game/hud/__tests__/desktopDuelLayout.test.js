import { describe, expect, it } from "vitest";
import { needsFan, duelHudScale } from "../desktopDuelLayout";

describe("large duel tables", () => {
  it("grows tablet controls only when there is room on both axes", () => {
    const tablet = (width, height) => duelHudScale({ width, height }, "tablet");
    expect(tablet(744, 1133)).toBe(1);
    expect(tablet(820, 1180)).toBe(1);
    expect(tablet(1024, 1024)).toBe(1);
    expect(tablet(912, 1368)).toBeGreaterThan(1);
    expect(tablet(1024, 1366)).toBeCloseTo(1.2);
    expect(duelHudScale({ width: 1024, height: 1366 })).toBe(1);
    expect(duelHudScale({ width: 1366, height: 1024 }, "desktop")).toBe(1);
  });

  it.each([
    [1280, 800, 1], [1920, 1080, 1], [3440, 1080, 1], [1920, 2160, 1],
    [2560, 1440, 4 / 3], [3840, 2160, 2], [5120, 2880, 2.5],
  ])("uses CSS space on both axes at %d × %d", (width, height, scale) => {
    expect(duelHudScale({ width, height })).toBeCloseTo(scale);
  });
});

describe("desktop duel hand", () => {
  it("uses the space left by the actual controls and keeps small hands inline", () => {
    const laptop = { width: 1248, turn: 264, base: 575, gap: 8, groups: 5 };
    expect(needsFan({ ...laptop, bay: 343 })).toBe(true);
    expect(needsFan({ ...laptop, bay: 143, groups: 2 })).toBe(false);
    expect(needsFan({ ...laptop, bay: 199, groups: 3 })).toBe(false);
    expect(needsFan({ ...laptop, bay: 255, groups: 4 })).toBe(true);
    expect(needsFan({ ...laptop, width: 1568, base: 699, bay: 343 })).toBe(false);
    expect(needsFan({ ...laptop, turn: 330, bay: 199, groups: 3 })).toBe(true);
  });

  it("folds a long tablet hand even with the smaller turn controls", () => {
    const tablet = { turn: 192, base: 429, gap: 8, groups: 5, bay: 331 };
    for (const width of [928, 991, 992, 1148]) {
      expect(needsFan({ ...tablet, width })).toBe(true);
      expect(needsFan({ ...tablet, width, groups: 2, bay: 145 })).toBe(false);
    }
  });

  it("only folds a pair when it would clip beside the tablet dice", () => {
    const tablet = { turn: 192, base: 427, gap: 16, groups: 2, bay: 143 };
    expect(needsFan({ ...tablet, width: 793 })).toBe(true);
    expect(needsFan({ ...tablet, width: 794 })).toBe(false);
    expect(needsFan({ ...tablet, width: 794, bay: 175 })).toBe(true);
    expect(needsFan({ ...tablet, width: 768, groups: 1, bay: 88 })).toBe(false);
  });
});
