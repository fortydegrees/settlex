import { describe, expect, it } from "vitest";
import groups from "../emojiData.json";
import { searchEmoji } from "../emojiSearch";

describe("avatar emoji", () => {
  const category = "Animals & Nature";
  const symbols = (query) => searchEmoji(groups, category, query).map(([emoji]) => emoji);

  it("browses a category until a search covers the full catalogue", () => {
    expect(symbols("")).toContain("🦊");
    expect(symbols("")).not.toContain("🛸");
    expect(symbols("Flying SAUCER")).toContain("🛸");
    expect(symbols("cote")).toContain("🇨🇮");
    expect(symbols("astronaut medium skin")).toContain("👩🏽‍🚀");
  });

  it.each(["👩🏽‍🚀", "👨‍👨‍👧‍👦", "🇬🇧", "🏳️‍🌈", "🫱🏾‍🫲🏻", "1️⃣", "❤️", "🏴󠁧󠁢󠁳󠁣󠁴󠁿"])("keeps %s as a single choice", (emoji) => {
    expect(symbols(` ${emoji} `)).toEqual([emoji]);
  });

  it("offers the emoji presentation without accepting arbitrary text or multiple symbols", () => {
    expect(symbols("❤")).toEqual(["❤️"]);
    expect(symbols("🦊🦊")).toEqual([]);
    expect(symbols("fox<script>")).toEqual([]);
  });

  it("has a single selectable entry for each supported symbol", () => {
    const all = Object.values(groups).flat().map(([emoji]) => emoji.replaceAll("\uFE0F", ""));
    expect(new Set(all).size).toBe(all.length);
  });
});
