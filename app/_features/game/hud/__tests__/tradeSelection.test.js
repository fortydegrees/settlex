import { describe, expect, it } from "vitest";
import { applyMaritimeTradeBatch, buildTopology, createEmptyState } from "@settlehex/game-core";
import {
  EMPTY_TRADE,
  getTradeRates,
  canGiveResource,
  canReceiveResource,
  getMaritimeTradeResult,
  getGiveSlotIndexes,
  getShownTrade,
  getTradeDeltas,
  getTradePayload,
  getTradeReceiveCapacity,
  giveResource,
  receiveResource,
  reconcileTrade,
  takeBackResource,
  unreceiveResource,
} from "../tradeSelection";

const rates = { Wood: 4, Brick: 4, Sheep: 2, Wheat: 4, Ore: 4 };
const hand = ["Wood", "Wood", "Wood", "Wood", "Wood", "Wood", "Wood", "Wood", "Sheep", "Sheep", "Ore"];
const give = (trade, resource) => giveResource({ trade, hand, rates, resource });
const pick = (trade, resource, bank = null) => receiveResource({ trade, rates, bank, resource });

describe("trade selection", () => {
  it("gives the whole rate in one tap and only while the hand covers it", () => {
    const once = give(EMPTY_TRADE, "Wood");
    expect(once.give).toEqual(["Wood", "Wood", "Wood", "Wood"]);
    const twice = give(once, "Wood");
    expect(twice.give).toHaveLength(8);
    expect(canGiveResource({ trade: twice, hand, rates, resource: "Wood" })).toBe(false);
    expect(give(twice, "Wood")).toBe(twice);
    expect(canGiveResource({ trade: EMPTY_TRADE, hand, rates, resource: "Ore" })).toBe(false);
  });

  it("adds a second kind instead of switching, and counts one pick per rate", () => {
    const trade = give(give(EMPTY_TRADE, "Wood"), "Sheep");
    expect(trade.give).toEqual(["Wood", "Wood", "Wood", "Wood", "Sheep", "Sheep"]);
    expect(getTradeReceiveCapacity(trade.give, rates)).toBe(2);
  });

  it("never offers a kind you give, and drops a pick when you start giving it", () => {
    const trade = pick(give(EMPTY_TRADE, "Wood"), "Sheep");
    expect(canReceiveResource({ trade, rates, bank: null, resource: "Wood" })).toBe(false);
    const nowGivingSheep = give(trade, "Sheep");
    expect(nowGivingSheep.receive).toEqual([]);
  });

  it("replaces the last pick when full and unpicks the tapped kind", () => {
    const trade = pick(give(EMPTY_TRADE, "Wood"), "Ore");
    expect(pick(trade, "Brick").receive).toEqual(["Brick"]);
    expect(unreceiveResource({ trade, resource: "Ore" }).receive).toEqual([]);
  });

  it("respects a finite bank's stock, counting earlier picks", () => {
    const bank = { Wood: 0, Brick: 1, Sheep: 0, Wheat: 0, Ore: 0 };
    const trade = give(give(EMPTY_TRADE, "Wood"), "Wood");
    expect(canReceiveResource({ trade, rates, bank, resource: "Ore" })).toBe(false);
    const one = pick(trade, "Brick", bank);
    expect(canReceiveResource({ trade: one, rates, bank, resource: "Brick" })).toBe(false);
  });

  it("takes a kind back and trims picks to the new capacity", () => {
    const trade = pick(pick(give(give(EMPTY_TRADE, "Wood"), "Sheep"), "Ore"), "Brick");
    const back = takeBackResource({ trade, rates, resource: "Sheep" });
    expect(back.give).toEqual(["Wood", "Wood", "Wood", "Wood"]);
    expect(back.receive).toEqual(["Ore"]);
  });

  it("returns only the last port payment and keeps the remaining trade confirmable", () => {
    const rates = { Ore: 2, Wood: 4 };
    const trade = { give: ["Ore", "Ore", "Wood", "Wood", "Wood", "Wood", "Ore", "Ore"], receive: ["Sheep", "Brick", "Sheep"] };
    const reduced = takeBackResource({ trade, rates, resource: "Ore" });
    expect(reduced).toEqual({ give: ["Ore", "Ore", "Wood", "Wood", "Wood", "Wood"], receive: ["Sheep", "Brick"] });
    expect(getTradePayload({ trade: reduced, rates, hand: trade.give, bank: null })).toEqual(reduced);
    expect(takeBackResource({ trade: reduced, rates, resource: "Ore" })).toEqual({ give: Array(4).fill("Wood"), receive: ["Sheep"] });
  });

  it("drops gives the hand no longer covers", () => {
    const trade = pick(give(EMPTY_TRADE, "Wood"), "Ore");
    const smaller = reconcileTrade({ trade, hand: ["Wood", "Wood"], rates, bank: null });
    expect(smaller).toEqual(EMPTY_TRADE);
  });

  it("produces a payload only when every rate has its pick, and reports deltas", () => {
    const given = give(EMPTY_TRADE, "Wood");
    expect(getTradePayload({ trade: given, hand, rates, bank: null })).toBeUndefined();
    const ready = pick(given, "Ore");
    expect(getTradePayload({ trade: ready, hand, rates, bank: null })).toEqual({
      give: ["Wood", "Wood", "Wood", "Wood"], receive: ["Ore"],
    });
    expect(getTradeDeltas(ready)).toEqual({ Wood: -4, Ore: 1 });
  });

  it("builds payloads the engine accepts, for two kinds at once", () => {
    const core = createEmptyState(["0", "1"]);
    const topology = buildTopology([]);
    const engineRates = getTradeRates({ core, coreTopology: topology, playerId: "0" });
    core.playerStateById["0"].resources = [
      ...Array(engineRates.Wood).fill("Wood"),
      ...Array(engineRates.Wheat).fill("Wheat"),
    ];
    const engineHand = core.playerStateById["0"].resources;
    let trade = giveResource({ trade: EMPTY_TRADE, hand: engineHand, rates: engineRates, resource: "Wood" });
    trade = giveResource({ trade, hand: engineHand, rates: engineRates, resource: "Wheat" });
    trade = receiveResource({ trade, rates: engineRates, bank: null, resource: "Ore" });
    trade = receiveResource({ trade, rates: engineRates, bank: null, resource: "Brick" });
    const payload = getTradePayload({ trade, hand: engineHand, rates: engineRates, bank: null });
    expect(applyMaritimeTradeBatch(core, topology, "0", payload)).toEqual({ ok: true });
  });

  it("finds this player's trade logged after the drawer opened", () => {
    const log = [
      { id: 7, type: "trade:maritime", actorId: "0", data: { give: { Wood: 4 }, receive: { Ore: 1 } } },
      { id: 9, type: "trade:maritime", actorId: "1", data: { give: { Wheat: 4 }, receive: { Ore: 1 } } },
      { id: 11, type: "trade:maritime", actorId: "0", data: { give: { Sheep: 2 }, receive: { Brick: 1 } } },
    ];
    expect(getMaritimeTradeResult(log, "0", 7)).toEqual({ id: 11, give: { Sheep: 2 }, receive: { Brick: 1 } });
    expect(getMaritimeTradeResult(log, "0", 11)).toBeNull();
  });

  it("keeps showing the trade that was sent after the hand stops covering it", () => {
    const sent = pick(give(EMPTY_TRADE, "Wood"), "Ore");
    const afterHand = ["Wood", "Wood", "Wood", "Wood", "Sheep", "Sheep", "Ore", "Ore"];
    const draft = reconcileTrade({ trade: sent, hand: afterHand.slice(4), rates, bank: null });
    // Reconciling against the post-trade hand would empty the drawer as it closes.
    expect(draft).toEqual(EMPTY_TRADE);
    const completed = { id: 4, give: { Wood: 4 }, receive: { Ore: 1 } };
    expect(getShownTrade({ draft, submitted: sent, pending: false, completed })).toBe(sent);
    expect(getShownTrade({ draft, submitted: sent, pending: true, completed: null })).toBe(sent);
    // Without a local submission the logged result is shown instead.
    expect(getShownTrade({ draft, submitted: null, pending: false, completed })).toEqual({
      give: ["Wood", "Wood", "Wood", "Wood"], receive: ["Ore"],
    });
    // A rejected submission leaves the live draft editable again.
    expect(getShownTrade({ draft, submitted: sent, pending: false, completed: null })).toBe(draft);
  });

  it("numbers new give cards by rendered (resource-order) slot, not tap order", () => {
    const sheepFirst = give({ give: [], receive: [] }, "Sheep");
    const next = give(sheepFirst, "Wood");
    // Wood renders before Sheep, so the new Wood cards take slots 0-3.
    expect(getGiveSlotIndexes(next.give, "Wood", 0)).toEqual([0, 1, 2, 3]);
    // Later kinds sit behind the Wood already shown, and repeats continue the run.
    expect(getGiveSlotIndexes(next.give, "Sheep", 0)).toEqual([4, 5]);
    expect(getGiveSlotIndexes(give(next, "Wood").give, "Wood", 4)).toEqual([4, 5, 6, 7]);
  });
});
