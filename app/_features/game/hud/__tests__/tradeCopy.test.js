import { describe, expect, it } from "vitest";
import { tradeGiveCaption, tradeHint } from "../tradeCopy";

const rates = { Wood: 4, Brick: 3, Sheep: 2, Wheat: 4, Ore: 4 };
const view = (give, receive, capacity) => ({ trade: { give, receive }, rates, capacity });

describe("trade drawer copy", () => {
  it("asks for a give card first, then the picks, then summarises the trade", () => {
    expect(tradeHint(view([], [], 0))).toMatch(/hand/);
    const giving = ["Wood", "Wood", "Wood", "Wood"];
    expect(tradeHint(view(giving, [], 1))).toMatch(/card you want/);
    expect(tradeHint(view(giving, ["Ore"], 1))).toBe("4 wood for 1 ore");
  });

  it("asks for as many cards as the capacity", () => {
    expect(tradeHint(view(["Brick", "Brick", "Brick", "Wood", "Wood", "Wood", "Wood"], [], 2))).toMatch(/2 cards/);
  });

  it("names the source of each given kind's rate", () => {
    expect(tradeGiveCaption(view([], [], 0))).toBe("You give");
    const caption = tradeGiveCaption(view(["Wood", "Brick", "Sheep"], [], 0));
    expect(caption).toContain("bank 4:1");
    expect(caption).toContain("port 3:1");
    expect(caption).toContain("sheep port 2:1");
  });
});
