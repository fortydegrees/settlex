import { describe, expect, it } from "vitest";
import { appendNewGames, historyApiHref, nextHistoryPage } from "../profileFormat";

const games = (...ids) => ids.map((id) => ({ archivedMatchId: id }));

describe("loading older history in place", () => {
  it("asks the games API for the page after the ones shown, in the current filter", () => {
    expect(nextHistoryPage(20, 20)).toBe(2);
    expect(nextHistoryPage(40, 20)).toBe(3);
    expect(historyApiHref("Ada Lovelace", { page: 2, opponents: "bots" }))
      .toBe("/api/profiles/Ada%20Lovelace/games?page=2&opponents=bots");
    expect(historyApiHref("Ada", { page: 3 })).toBe("/api/profiles/Ada/games?page=3");
  });

  it("skips games already on screen when a newly finished game shifts the pages", () => {
    expect(appendNewGames(games("a", "b"), games("b", "c")).map((game) => game.archivedMatchId))
      .toEqual(["a", "b", "c"]);
  });
});
