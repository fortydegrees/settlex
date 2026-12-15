import { describe, expect, it } from "vitest";
import { getActionLogRows, getPendingProduction, getVisibleGameLog } from "../animatedGameLog.js";

const entries = [
  { id: 1, type: "build:settlement" },
  { id: 2, type: "resource:gain" },
  { id: 3, type: "roll" },
  { id: 4, type: "resource:gain" },
  { id: 5, type: "resource:shortage" },
  { id: 6, type: "build:road" },
  { id: 7, type: "roll" },
  { id: 8, type: "resource:gain" },
  { id: 9, type: "robber:steal" }
];

describe("animated game log", () => {
  it("holds only gains already in the presented hand until their cards land", () => {
    const roll = [
      { id: 1, type: "roll" },
      { id: 2, type: "resource:gain", actorId: "0", data: { resources: { Sheep: 2 } } },
      { id: 3, type: "resource:gain", actorId: "1", data: { resources: { Ore: 1, Wood: 1 } } },
      { id: 4, type: "resource:shortage" }
    ];
    const pending = new Set(getActionLogRows(roll, "roll").payoutIds);
    expect(getPendingProduction([], pending)).toEqual({});
    expect(getPendingProduction(roll, pending)).toEqual({
      0: { resources: { Sheep: 2 }, total: 2 },
      1: { resources: { Ore: 1, Wood: 1 }, total: 2 }
    });
    expect(getPendingProduction(roll, new Set())).toEqual({});
    expect(getPendingProduction([...roll, { id: 5, type: "turn:end" }], pending)[0].total).toBe(2);
    expect(getPendingProduction([...roll, { id: 5, type: "build:road" }], pending)).toEqual({});
    expect(getPendingProduction([{ type: "dev:play" }, roll[1]], pending)).toEqual({});
    expect(getPendingProduction([{ type: "build:settlement" }, roll[1]], pending)[0].total).toBe(2);
  });

  it("shows the roll result before the cards finish and allows following actions through", () => {
    const { actionId, payoutIds } = getActionLogRows(entries.slice(0, 5), "roll");
    expect(getVisibleGameLog(entries, new Set([actionId, ...payoutIds])).map(({ id }) => id))
      .toEqual([1, 2, 6, 7, 8, 9]);
    expect(getVisibleGameLog(entries, new Set(payoutIds)).map(({ id }) => id))
      .toEqual([1, 2, 3, 6, 7, 8, 9]);
  });

  it("holds starting resources without delaying the settlement entry", () => {
    const setup = [
      { id: 1, type: "build:settlement" },
      { id: 2, type: "award:longestRoad" },
      { id: 3, type: "resource:gain" }
    ];
    const { payoutIds } = getActionLogRows(setup, "build:settlement");
    expect(getVisibleGameLog(setup, new Set(payoutIds))).toEqual(setup.slice(0, 2));
    expect(getVisibleGameLog(setup, new Set())).toBe(setup);
  });

  it.each([
    ["yearOfPlenty", "resource:gain"],
    ["monopoly", "dev:monopolyResult"]
  ])("shows the %s play promptly and ties only its result to the effect", (cardType, resultType) => {
    const log = [
      ...entries,
      { id: 10, type: "dev:play", data: { cardType } },
      { id: 11, type: resultType }
    ];
    const { payoutIds } = getActionLogRows(log, "dev:play", cardType);
    expect(getVisibleGameLog(log, new Set(payoutIds))).toEqual(log.slice(0, -1));
    expect(getActionLogRows(log, "dev:play", "roadBuilding")).toBeNull();
  });

  it("matches a roll even without any resource payout and ignores an older action", () => {
    expect(getActionLogRows(entries.slice(0, 3), "roll"))
      .toEqual({ actionId: 3, payoutIds: [] });
    expect(getActionLogRows(entries.slice(0, 6), "roll")).toBeNull();
  });

  it("holds only the payouts from pending rolls and restores them in order", () => {
    expect(getVisibleGameLog(entries, new Set([4, 5, 8])).map(({ id }) => id))
      .toEqual([1, 2, 3, 6, 7, 9]);
    expect(getVisibleGameLog(entries, new Set([8])).map(({ id }) => id))
      .toEqual([1, 2, 3, 4, 5, 6, 7, 9]);
    expect(getVisibleGameLog(entries, new Set())).toBe(entries);
  });
});
