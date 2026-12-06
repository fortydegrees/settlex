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

  it("announces how many picks are still needed", () => {
    const giving = ["Brick", "Brick", "Brick", "Wood", "Wood", "Wood", "Wood"];
    expect(tradeHint(view(giving, [], 2))).toMatch(/2 cards/);
    expect(tradeHint(view(giving, ["Sheep"], 2))).toBe("1 of 2 selected. Choose 1 more.");
  });

  it("names the source of each given kind's rate", () => {
    expect(tradeGiveCaption(view([], [], 0))).toBe("You give");
    const caption = tradeGiveCaption(view(["Wood", "Brick", "Sheep"], [], 0));
    expect(caption).toContain("bank 4:1");
    expect(caption).toContain("port 3:1");
    expect(caption).toContain("sheep port 2:1");
  });
});
