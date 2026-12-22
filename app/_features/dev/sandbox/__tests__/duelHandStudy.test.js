import { describe, expect, it } from "vitest";
import { studyHand } from "../duelHandStudy";

describe("full hand fixture", () => {
  it("leaves the default full hand alone and allows repeatable smaller snapshots", () => {
    const cards = ["knight", "knight", "monopoly", "yearOfPlenty", "roadBuilding", "victoryPoint", "victoryPoint"];
    for (const raw of [null, "", "-1", "8", "ten"]) expect(studyHand(cards, raw)).toEqual(cards);
    expect(studyHand(cards, "0")).toEqual([]);
    expect(studyHand(cards, "2")).toEqual(["knight", "monopoly"]);
    expect(new Set(studyHand(cards, "5")).size).toBe(5);
    expect(studyHand(cards, "7")).toEqual(cards);
    expect(cards).toHaveLength(7);
  });
});
