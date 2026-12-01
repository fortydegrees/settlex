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
      ["Fox", "You"],
      ["Fern", "Bot"],
    ]);
    expect(result.rows[0].emoji).toBe("🦊");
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
    expect(result.rows.every((row) => row.seatLabel !== "You")).toBe(true);
  });
});
