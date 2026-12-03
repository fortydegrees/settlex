import { describe, expect, it } from "vitest";
import {
  PRESS_PITCH_VARIATION,
  PRESS_SOUNDS,
  buildPressSprite,
  pickPressRate,
  pickPressSample,
} from "./pressSounds";

describe("press sounds", () => {
  it("maps each sample's press and release in the Button Sounds sprite layout", () => {
    expect(buildPressSprite(2)).toEqual({
      down1: [1000, 190],
      up1: [1200, 790],
      down2: [2000, 190],
      up2: [2200, 790],
    });
  });

  it("only names the samples each file actually has", () => {
    for (const { samples } of Object.values(PRESS_SOUNDS)) {
      const sprite = buildPressSprite(samples);
      expect(Object.keys(sprite)).toHaveLength(samples * 2);
      expect(sprite[`down${samples + 1}`]).toBeUndefined();
    }
  });

  it("never repeats the sample just played", () => {
    for (let previous = 1; previous <= 6; previous += 1) {
      for (const roll of [0, 0.2, 0.5, 0.8, 0.999]) {
        const sample = pickPressSample(6, previous, () => roll);
        expect(sample).not.toBe(previous);
        expect(sample).toBeGreaterThanOrEqual(1);
        expect(sample).toBeLessThanOrEqual(6);
      }
    }
  });

  it("can reach every other sample after a press", () => {
    const seen = new Set();
    for (let i = 0; i < 5; i += 1) seen.add(pickPressSample(6, 3, () => i / 5));
    expect([...seen].sort()).toEqual([1, 2, 4, 5, 6]);
  });

  it("uses any sample first, and the only sample when there is one", () => {
    expect(pickPressSample(7, null, () => 0)).toBe(1);
    expect(pickPressSample(7, null, () => 0.999)).toBe(7);
    expect(pickPressSample(1, 1, () => 0.5)).toBe(1);
  });

  it("varies pitch within the configured range", () => {
    expect(pickPressRate(PRESS_PITCH_VARIATION, () => 0)).toBeCloseTo(0.9);
    expect(pickPressRate(PRESS_PITCH_VARIATION, () => 0.5)).toBeCloseTo(1);
    expect(pickPressRate(PRESS_PITCH_VARIATION, () => 1)).toBeCloseTo(1.1);
  });
});
