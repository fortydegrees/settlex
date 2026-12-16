import { describe, expect, it } from "vitest";
import {
  createKnightDisplayOverride,
  removeKnightDisplayOverride,
  upsertKnightDisplayOverride
} from "../devCardPlayPresentation";

const payload = {
  playerId: "0",
  cardType: "knight",
  previousKnightsPlayed: 2,
  nextKnightsPlayed: 3,
  previousLargestArmyOwnerId: null,
  nextLargestArmyOwnerId: "0"
};

describe("dev card play presentation helpers", () => {
  it("freezes Knight display at the pre-play values", () => {
    expect(createKnightDisplayOverride(payload)).toEqual({
      playerId: "0",
      knightsPlayed: 2,
      largestArmyOwnerId: null
    });
  });

  it("releases only the resolving knight so the live totals can show through", () => {
    const other = createKnightDisplayOverride({ ...payload, playerId: "1" });
    const frozen = upsertKnightDisplayOverride({ "1": other }, createKnightDisplayOverride(payload));
    expect(removeKnightDisplayOverride(frozen, "0")).toEqual({ "1": other });
    expect(frozen["0"].knightsPlayed).toBe(2);
  });

  it("upserts and removes overrides by player id", () => {
    const upserted = upsertKnightDisplayOverride({}, createKnightDisplayOverride(payload));
    expect(upserted["0"].knightsPlayed).toBe(2);
    expect(removeKnightDisplayOverride(upserted, "0")).toEqual({});
  });
});
