import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, it, expect, vi } from "vitest";
import { getVpDisplay } from "../PlayerAvatarStatsUtils";
import { VictoryPointBadge } from "../VictoryPointBadge";

// Expose the tooltip content to the server renderer without a browser portal.
vi.mock("../../../../ui/Tooltip", () => ({
  Tooltip: ({ children, label }) => React.createElement(React.Fragment, null,
    children, React.createElement("span", { role: "tooltip" }, label)),
}));

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const playerAvatarStatsPath = path.resolve(process.cwd(), "app/_features/game/hud/PlayerAvatarStats.js");

describe("getVpDisplay", () => {
  it("shows public points only for opponents", () => {
    expect(getVpDisplay({ publicPoints: 3, totalPoints: 5, isMe: false }))
      .toBe("3");
  });

  it("breaks out victory cards when an opponent's replay hand is visible", () => {
    expect(getVpDisplay({ publicPoints: 12, totalPoints: 13, isMe: false, revealHand: true })).toBe("12 (+1)");
  });

  it("includes hidden cards in the local score without a second number", () => {
    expect(getVpDisplay({ publicPoints: 7, totalPoints: 9, isMe: true })).toBe("9");
  });
});

describe("VictoryPointBadge", () => {
  const core = {
    buildingsByNodeId: { a: { type: "city", ownerId: "0" } },
    awards: {},
    playerStateById: { "0": { devCards: ["victoryPoint", "knight", "victoryPoint"] } },
  };
  const renderBadge = (props = {}) => renderToStaticMarkup(
    React.createElement(VictoryPointBadge, { core, playerId: "0", isMe: true, ...props })
  );

  it("offers the public score only to the player with hidden points", () => {
    const own = renderBadge();
    expect(own).toContain(">4</span>");
    expect(own).toContain("<button");
    expect(own).toContain("Opponents see 2");
    const opponent = renderBadge({ isMe: false });
    expect(opponent).toContain(">2</span>");
    expect(opponent).not.toContain(">4</span>");
    expect(opponent).not.toContain("<button");
    expect(opponent).not.toContain('role="tooltip"');
    expect(renderBadge({ isMe: false, revealHand: true })).not.toContain("<button");
  });

  it("keeps the badge passive until the first hidden point is revealed", () => {
    const markup = renderBadge({ vpDisplayOverride: { publicPoints: 2, totalPoints: 2 } });
    expect(markup).toContain(">2</span>");
    expect(markup).not.toContain("<button");
    expect(markup).not.toContain('role="tooltip"');
  });

  it("freezes the animated score and the tooltip together during a card purchase", () => {
    const markup = renderBadge({ vpDisplayOverride: { publicPoints: 7, totalPoints: 9 } });
    expect(markup).toContain('aria-live="polite"');
    expect(markup).toContain(">9</span>");
    expect(markup).toContain("Opponents see 7");
  });
});

describe("PlayerAvatarStats", () => {
  it("allows Knight count and Largest Army display to be temporarily overridden", () => {
    const source = fs.readFileSync(playerAvatarStatsPath, "utf8");

    expect(source).toContain("knightDisplayOverride");
    expect(source).toContain("knightDisplayOverride?.knightsPlayed");
    expect(source).toContain("knightDisplayOverride?.largestArmyOwnerId");
    expect(source).toContain("`p${player.id}-largest-army`");
  });

  it("allows callers to add state-specific avatar chrome", () => {
    const source = fs.readFileSync(playerAvatarStatsPath, "utf8");

    expect(source).toContain('avatarClassName = ""');
    expect(source).toContain("${avatarClassName}");
  });
});
