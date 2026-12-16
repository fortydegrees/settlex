import { describe, expect, it } from "vitest";
import { tradeHint } from "../tradeCopy";

const view = (give, receive, capacity) => ({ trade: { give, receive }, capacity });

describe("trade drawer copy", () => {
  it("asks for a give card first, then the picks, then summarises the trade", () => {
    expect(tradeHint(view([], [], 0))).toMatch(/hand/);
    const giving = ["Wood", "Wood", "Wood", "Wood"];
    expect(tradeHint(view(giving, [], 1))).toMatch(/card you want/);
    expect(tradeHint(view(giving, ["Ore"], 1))).toBe("4 wood for 1 ore");
  });

  it("announces how many picks are still needed", () => {
    const giving = ["Brick", "Brick", "Brick", "Wood", "Wood", "Wood", "Wood"];
    expect(tradeHint(view(giving, [], 2))).toMatch(/2 cards/);
    expect(tradeHint(view(giving, ["Sheep"], 2))).toBe("1 of 2 selected. Choose 1 more.");
  });

  it("summarises mixed trades and groups repeated picks", () => {
    const giving = ["Brick", "Brick", "Brick", "Sheep", "Sheep"];
    expect(tradeHint(view(giving, ["Ore", "Ore"], 2))).toBe("3 brick and 2 sheep for 2 ore");
  });
});
