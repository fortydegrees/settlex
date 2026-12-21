import { describe, expect, it } from "vitest";
import { getActionLogRows, getPendingProduction, getStealResult, getVisibleGameLog } from "../animatedGameLog.js";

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
  it("holds the winning card's outcome until the reveal has finished", () => {
    const history = [{ type: "award:largestArmy" }, { type: "turn:end" }];
    const win = { id: 8, type: "game:over", actorId: "0" };
    const draw = [...history, { id: 7, type: "dev:buy", actorId: "0" }, win];
    expect(getVisibleGameLog(draw, new Set(), { playerId: "0", afterLogId: 6 }, true)).toEqual(history);
    expect(getVisibleGameLog(draw, new Set(), null, true)).toEqual(draw.slice(0, -1));
    const play = [...history, { type: "dev:play" }, { type: "award:largestArmy" }, win];
    expect(getVisibleGameLog(play, new Set(), null, true)).toEqual(play.slice(0, -2));
    expect(getVisibleGameLog(play, new Set())).toBe(play);
  });

  it("only holds the new local purchase until the buyer's reveal finishes", () => {
    const log = [
      { id: 1, type: "dev:buy", actorId: "0" },
      { id: 2, type: "dev:buy", actorId: "1" },
      { id: 3, type: "dev:buy", actorId: "0", data: { cardType: "knight" } },
      { id: 4, type: "turn:end", actorId: "0" },
    ];
    const purchase = { playerId: "0", afterLogId: 1 };
    expect(getVisibleGameLog(log, new Set([4]), purchase)).toEqual(log.slice(0, 2));
    expect(getVisibleGameLog(log, new Set(), purchase)).toEqual([log[0], log[1], log[3]]);
    expect(getVisibleGameLog(log, new Set())).toBe(log);
  });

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

  it.each([
    ["yearOfPlenty", "resource:gain", { resources: { Wood: 1, Brick: 1 } }, { Wood: 1, Brick: 1 }],
    ["monopoly", "dev:monopolyResult", { resource: "Ore", amountStolen: 2 }, { Ore: 2 }],
  ])("keeps a confirmed %s payout out of the hand until its flight lands", (cardType, type, data, resources) => {
    const log = [
      { id: 1, type: "dev:play", actorId: "0", data: { cardType } },
      { id: 2, type, actorId: "0", data },
    ];
    const pending = new Set([2]);
    expect(getPendingProduction(log, pending)).toEqual({ 0: { resources, total: 2 } });
    expect(getPendingProduction(log, new Set())).toEqual({});
    expect(getPendingProduction([...log, { type: "build:road" }], pending)).toEqual({});
  });

  it.each([["0", "Wheat"], [1, "Wheat"], ["2", null], [null, null], [undefined, null]])(
    "only gives the thief and victim a face-up steal, including viewer %s", (viewerId, visibleResource) => {
      const steal = { id: 2, type: "robber:steal", actorId: "0", data: { victimId: "1", resource: "Wheat" } };
      const payload = { thiefId: "0", victimId: "1" };
      const result = getStealResult([steal, { type: "award:largestArmy" }], payload, viewerId);
      expect(result).toEqual({ actionId: 2, visibleResource });
    }
  );

  it("never fills a masked or unrelated steal from a previous result", () => {
    const payload = { thiefId: "0", victimId: "1" };
    const known = { id: 1, type: "robber:steal", actorId: "0", data: { victimId: "1", resource: "Wood" } };
    const masked = { ...known, id: 2, data: { victimId: "1" } };
    expect(getStealResult([known, masked], payload, "0")).toEqual({ actionId: 2, visibleResource: null });
    expect(getStealResult([known, { type: "robber:move" }], payload, "0")).toBeNull();
    expect(getStealResult([known], { ...payload, victimId: "2" }, "0")).toBeNull();
    expect(getStealResult([known], { ...payload, thiefId: "2" }, "1")).toBeNull();
    expect(getStealResult([], payload, "0")).toBeNull();
  });

  it("holds the stolen card until landing without filling in a hidden resource", () => {
    const move = { id: 1, type: "robber:move", actorId: "0" };
    const steal = { id: 2, type: "robber:steal", actorId: "0", data: { victimId: "1" } };
    const pending = new Set([steal.id]);
    expect(getPendingProduction([move, steal], pending)).toEqual({ 0: { resources: {}, total: 1 } });
    const known = { ...steal, data: { ...steal.data, resource: "Sheep" } };
    expect(getPendingProduction([move, known], pending)).toEqual({ 0: { resources: { Sheep: 1 }, total: 1 } });
    expect(getPendingProduction([move, known, { type: "build:city" }], pending)).toEqual({});
    expect(getPendingProduction([move, known], new Set())).toEqual({});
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
