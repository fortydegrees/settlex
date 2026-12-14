import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { DUEL_RULESET, STANDARD_RULESET } from "@settlehex/game-core";
import { HowToPlay } from "../HowToPlay";

vi.mock("next/image", () => ({ default: props => React.createElement("img", props) }));

const guide = ruleset => renderToStaticMarkup(React.createElement(HowToPlay, { ruleset }))
  .replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");

describe("How to play", () => {
  it("explains the default duel, its costs and friendly robber protection", () => {
    const text = guide(DUEL_RULESET);
    expect(text).toContain("First to 15 victory points");
    expect(text).toContain("more than 9 resource cards");
    expect(text).toContain("City 2 Wheat 3 Ore");
    expect(text).toContain("Development card Sheep Wheat Ore");
    expect(text).toContain("2 visible points or fewer");
  });

  it("shows the host’s values and leaves out disabled rules", () => {
    const text = guide({
      ...STANDARD_RULESET, victoryPointsToWin: 12, discardLimit: 8, devCardsEnabled: false,
      buildCosts: { ...STANDARD_RULESET.buildCosts, road: { Wood: 2, Brick: 1 } },
    });
    expect(text).toContain("First to 12 victory points");
    expect(text).toContain("more than 8 resource cards");
    expect(text).toContain("Road 2 Wood Brick");
    expect(text).not.toMatch(/development card|largest army|visible points/i);
  });
});
