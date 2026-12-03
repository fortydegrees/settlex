import { describe, expect, it } from "vitest";
import { appendNewGames, historyApiHref, historyHref } from "../profileFormat";

const games = (...ids) => ids.map((id) => ({ archivedMatchId: id }));

describe("loading older history in place", () => {
  it("asks the games API for the page after the last cursor, in the current filter", () => {
    expect(historyApiHref("Ada Lovelace", { cursor: "abc_-1", opponents: "bots" }))
      .toBe("/api/profiles/Ada%20Lovelace/games?cursor=abc_-1&opponents=bots");
    expect(historyApiHref("Ada")).toBe("/api/profiles/Ada/games");
    expect(historyHref("Ada", { opponents: "people" })).toBe("/u/Ada/games?opponents=people");
    expect(historyHref("Ada")).toBe("/u/Ada/games");
  });

  it("never shows a game twice when a page arrives twice", () => {
    expect(appendNewGames(games("a", "b"), games("b", "c")).map((game) => game.archivedMatchId))
      .toEqual(["a", "b", "c"]);
  });
});
