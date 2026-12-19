import { describe, expect, it, vi } from "vitest";
import {
  createKnightDisplayOverride,
  removeKnightDisplayOverride,
  syncParkedDevCards,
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
  it("tracks remaining roads and releases the card when the turn ends early", () => {
    const card = {
      payload: { cardType: "roadBuilding" },
      el: { remove: vi.fn() }, intro: { kill: vi.fn() }, showRoadsLeft: vi.fn(),
    };
    const actors = new Map([["build", card]]);
    syncParkedDevCards(actors, { effectId: "build", type: "roadBuilding", pendingRoads: 1 });
    expect(card.showRoadsLeft).toHaveBeenCalledWith(1);
    expect(card.el.remove).not.toHaveBeenCalled();
    syncParkedDevCards(actors, null);
    expect(actors.size).toBe(0);
    expect(card.intro.kill).toHaveBeenCalledOnce();
    expect(card.el.remove).toHaveBeenCalledOnce();
  });

  it("clears abandoned choices without interrupting an active payout or sandbox replay", () => {
    const choice = { payload: { cardType: "monopoly" }, el: { remove: vi.fn() } };
    const actors = new Map([
      ["choice", choice],
      ["payout", { ...choice, resolving: true }],
      ["sandbox", { ...choice, payload: { ...choice.payload, debugReplay: true } }],
    ]);
    syncParkedDevCards(actors, null);
    expect([...actors.keys()]).toEqual(["payout", "sandbox"]);
    expect(choice.el.remove).toHaveBeenCalledOnce();
  });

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
