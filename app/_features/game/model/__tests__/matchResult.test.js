import { describe, expect, it } from "vitest";
import { getMatchResult } from "../matchResult";

describe("match result", () => {
  const scoreboard = [
    { id: "1", name: "Fern", vp: 8 },
    { id: "0", name: "Fox", vp: 5, isWinner: true },
  ];
  it("describes a forfeit even when the winner trails on points", () => {
    const result = getMatchResult({
      scoreboard,
      reason: "Resignation",
      viewerId: "0",
      metadata: [{ id: "1", data: { participantType: "bot" } }],
      emojiMap: { 0: "🦊" },
    });
    expect(result.rows.map((row) => [row.name, row.seatLabel])).toEqual([
      ["Fox", ""],
      ["Fern", "Bot"],
    ]);
    expect(result.rows[0]).toMatchObject({ emoji: "🦊", isViewer: true });
    expect(result.caption).toBe("Fox wins by resignation");
    expect(result.reason).toBe("Fern resigned");
  });

  it("uses the full finishing order and no viewer labels for spectators", () => {
    const result = getMatchResult({
      scoreboard: [scoreboard[0], { ...scoreboard[1], vp: 10 }, { id: "2", name: "Ash", vp: 6 }],
      reason: "victoryPoints",
    });
    expect(result.caption).toBe("Fox wins 10–8–6");
    expect(result.reason).toBe("");
    expect(result.rows.every((row) => !row.isViewer)).toBe(true);
  });

  it("shows match-time rating movement by archived seat, including provisional progress", () => {
    const result = getMatchResult({
      scoreboard,
      viewerId: "0",
      ratingResult: {
        status: "rated",
        changes: [
          { seatId: "1", change: -107, rating: "1393?", games: 1, provisional: true },
          { seatId: "0", change: 107, rating: "1607?", games: 1, provisional: true },
        ],
      },
    });
    expect(result.rows.map(({ ratingChange, seatLabel }) => [ratingChange, seatLabel])).toEqual([
      [107, "Rating 1607? · 1 of about 9 games"],
      [-107, "Rating 1393?"],
    ]);
  });

  it("preserves zero changes and distinguishes pending from unrated results", () => {
    const result = getMatchResult({
      scoreboard,
      ratingResult: { status: "rated", changes: [{ seatId: "0", change: 0, rating: "1740" }] },
    });
    expect(result.rows[0].ratingChange).toBe(0);
    expect(result.rows[0].seatLabel).toBe("Rating 1740");
    expect(getMatchResult({ scoreboard, ratingResult: { status: "pending" } }).rows[0].ratingPending).toBe(true);
    expect(getMatchResult({ scoreboard, ratingResult: { status: "unrated" } }).rows[0].ratingChange).toBeUndefined();
  });

  it("explains confirmed early public-match aborts without giving a loss a rating change", () => {
    const result = getMatchResult({
      scoreboard,
      reason: "Disconnect Forfeit",
      ratingResult: { status: "aborted" },
    });
    expect(result.reason).toMatch(/Fern left before anyone placed a settlement/);
    expect(result.rows.every((row) => row.ratingChange === undefined)).toBe(true);
  });
});
