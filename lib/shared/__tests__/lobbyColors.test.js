import { describe, expect, it } from "vitest";
import { lobbyColorsConflict } from "../lobbyColors.js";

describe("lobby seat colours", () => {
  it.each([
    ["red", "maroon"],
    ["white", "silver"],
    ["brown", "orange"],
    ["brown", "tan"],
    ["brown", "gold"],
    ["green", "lime"],
    ["sky", "teal"],
    ["magenta", "coral"],
  ])("blocks %s and %s whichever player picks first", (first, second) => {
    expect(lobbyColorsConflict(first, second)).toBe(true);
    expect(lobbyColorsConflict(second, first)).toBe(true);
  });

  it.each([
    ["sky", "royal"],
    ["violet", "magenta"],
    ["maroon", "coral"],
    ["red", "brown"],
  ])("keeps %s and %s available together", (first, second) => {
    expect(lobbyColorsConflict(first, second)).toBe(false);
    expect(lobbyColorsConflict(second, first)).toBe(false);
  });

  it("applies the same restrictions to saved colour aliases", () => {
    expect(lobbyColorsConflict("amber", "brown")).toBe(true);
    expect(lobbyColorsConflict("green", "olive")).toBe(true);
    expect(lobbyColorsConflict("cyan", "sky")).toBe(true);
    expect(lobbyColorsConflict("pink", "magenta")).toBe(true);
    expect(lobbyColorsConflict("sky", "blue")).toBe(false);
  });
});
