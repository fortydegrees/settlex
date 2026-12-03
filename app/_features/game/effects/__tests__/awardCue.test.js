import { describe, expect, it } from "vitest";
import { resolveAwardCue } from "../awardCue";

const takeover = (awardType, viewerPlayerId) =>
  resolveAwardCue({ awardType, playerId: "1", previousOwnerId: "0", viewerPlayerId });

describe("award cue", () => {
  it("plays the claim fanfare for the new owner", () => {
    expect(takeover("longestRoad", "1")).toBe("award:claim:road");
    expect(takeover("largestArmy", "1")).toBe("award:claim:army");
  });

  it("plays the mirrored loss for the player the award was taken from", () => {
    expect(takeover("longestRoad", "0")).toBe("award:lost:road");
    expect(takeover("largestArmy", "0")).toBe("award:lost:army");
  });

  it("plays an unclaimed road loss only for the previous owner", () => {
    const loss = { awardType: "longestRoad", previousOwnerId: "0" };
    expect(resolveAwardCue({ ...loss, viewerPlayerId: "0" })).toBe("award:lost:road");
    expect(resolveAwardCue({ ...loss, viewerPlayerId: "1" })).toBeNull();
    expect(resolveAwardCue({ ...loss, viewerPlayerId: null })).toBeNull();
  });

  it("is silent for spectators", () => {
    expect(takeover("longestRoad", null)).toBeNull();
    expect(takeover("largestArmy", undefined)).toBeNull();
  });

  it("is silent for a player who neither gained nor lost the award", () => {
    expect(takeover("longestRoad", "2")).toBeNull();
  });

  it("plays only the claim when nobody held the award before", () => {
    const first = { awardType: "largestArmy", playerId: "1", previousOwnerId: null };
    expect(resolveAwardCue({ ...first, viewerPlayerId: "1" })).toBe("award:claim:army");
    expect(resolveAwardCue({ ...first, viewerPlayerId: "0" })).toBeNull();
  });

  it("matches numeric and string player ids", () => {
    expect(resolveAwardCue({
      awardType: "longestRoad", playerId: 1, previousOwnerId: 0, viewerPlayerId: "0"
    })).toBe("award:lost:road");
  });
});
