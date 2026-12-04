import { describe, expect, it } from "vitest";
import { buildTopology, createEmptyState } from "@settlehex/game-core";
import { maritimeTrade } from "../../../../../lib/game-runtime/moves/tradeMoves.js";
import {
  DISCARD_STAGGER,
  TRADE_GIVE_STAGGER,
  buildDevCardBuyTransfer,
  buildDiscardTransfers,
  buildMaritimeTradeTransfers,
  getMaritimeTradeEffectId,
  buildRobberStealTransfers
} from "../cardTransferPayloads";
import {
  TRANSFER_WAVE_PAUSE,
  advancePlayerResourceSnapshots,
  getRobberStealVisibleResource,
  scheduleTransferStarts
} from "../cardTransfer";

describe("cardTransferPayloads", () => {
  it("builds public dev-card purchase transfer payloads", () => {
    expect(buildDevCardBuyTransfer({ playerId: "1" })).toEqual([
      {
        kind: "dev",
        fromKind: "bank",
        toKind: "player",
        toPlayerId: "1",
        cueName: "devcard:buy:public",
        startScale: 0.72,
        endScale: 0.86
      }
    ]);
  });

  it("sends a trade's given cards out first, then brings the received cards in", () => {
    const transfers = buildMaritimeTradeTransfers({
      playerId: "0",
      give: ["Ore", "Ore"],
      receive: ["Brick"]
    });
    expect(transfers.map(({ resource, fromKind, toKind, cueName }) => ({
      resource, fromKind, toKind, cueName
    }))).toEqual([
      { resource: "Ore", fromKind: "player", toKind: "bank", cueName: "resource:travel:out" },
      { resource: "Ore", fromKind: "player", toKind: "bank", cueName: "resource:travel:out" },
      { resource: "Brick", fromKind: "bank", toKind: "player", cueName: undefined }
    ]);

    const starts = scheduleTransferStarts(transfers);
    const lastGiveLands = starts[1] + 0.12 + 0.52;
    expect(starts[0]).toBe(0);
    expect(starts[1]).toBeCloseTo(TRADE_GIVE_STAGGER);
    expect(starts[2]).toBeCloseTo(lastGiveLands + TRANSFER_WAVE_PAUSE);
  });

  it("spaces discarded cards evenly at the discard spacing", () => {
    const starts = scheduleTransferStarts(
      buildDiscardTransfers({ playerId: "2", resources: ["Wood", "Sheep", "Ore"] })
    );
    expect(starts).toEqual([0, DISCARD_STAGGER, 2 * DISCARD_STAGGER]);
  });

  it("keeps transfers without their own spacing on the default stagger", () => {
    const starts = scheduleTransferStarts([{ kind: "resource" }, { kind: "resource" }]);
    expect(starts[0]).toBe(0);
    expect(starts[1]).toBeGreaterThan(0);
    expect(starts[1]).toBeLessThan(DISCARD_STAGGER);
  });

  it("starts a trade's cards from the drawer when the submission matches", () => {
    const payload = { effectId: "trade:maritime:0:turn-5:log-12", playerId: "0", give: ["Wood", "Wood", "Wood", "Wood"], receive: ["Ore"] };
    const slot = (resource, side) => ({ resource, side, face: {}, rect: { left: 1, top: 2, width: 56, height: 76 } });
    const slots = [...Array(4).fill(null).map(() => slot("Wood", "give")), slot("Ore", "receive")];
    const transfers = buildMaritimeTradeTransfers(payload, { effectId: payload.effectId, slots });
    expect(transfers.map((transfer) => transfer.discardSlot?.resource)).toEqual(["Wood", "Wood", "Wood", "Wood", "Ore"]);
    expect(buildMaritimeTradeTransfers(payload, { effectId: "other", slots }).some((transfer) => transfer.discardSlot)).toBe(false);
    expect(buildMaritimeTradeTransfers(payload).some((transfer) => transfer.discardSlot)).toBe(false);
  });

  it("predicts the effect id the maritime trade move emits", () => {
    const core = createEmptyState(["0"]);
    core.playerStateById["0"].resources = Array(8).fill("Ore");
    const G = { core, coreTopology: buildTopology([]), gameLog: [{ id: 6 }], gameLogSeq: 6 };
    const emitted = [];
    const context = { G, playerID: "0", ctx: { turn: 9 }, effects: { maritimeTrade: (event) => emitted.push(event.effectId) } };
    const trade = { give: Array(4).fill("Ore"), receive: ["Wood"] };
    for (let i = 0; i < 2; i += 1) {
      const predicted = getMaritimeTradeEffectId({ playerId: "0", turn: 9, gameLogSeq: G.gameLogSeq });
      maritimeTrade.move(context, trade);
      expect(emitted.at(-1)).toBe(predicted);
    }
  });

  it("matches given cards to drawer slots by resource, not tap order", () => {
    // Drawer renders Wood first; the player tapped Sheep first, so payload.give is Sheep-first.
    const payload = { effectId: "trade:maritime:0:turn-7:log-3", playerId: "0", give: ["Sheep", "Sheep", "Wood"], receive: ["Ore"] };
    const slot = (resource, side) => ({ resource, side, face: {}, rect: { left: 1, top: 2, width: 56, height: 76 } });
    const slots = [slot("Wood", "give"), slot("Sheep", "give"), slot("Sheep", "give"), slot("Ore", "receive")];
    const transfers = buildMaritimeTradeTransfers(payload, { effectId: payload.effectId, slots });
    expect(transfers.map((transfer) => transfer.discardSlot)).toEqual([slots[1], slots[2], slots[0], slots[3]]);
  });

  it("builds discard transfers with smaller destination scale", () => {
    expect(
      buildDiscardTransfers({
        playerId: "2",
        resources: ["Wood", "Sheep"]
      })
    ).toEqual([
      {
        kind: "resource",
        resource: "Wood",
        fromKind: "player",
        toKind: "discard",
        fromPlayerId: "2",
        hidden: false,
        endScale: 0.72,
        cueName: "resource:travel:out",
        stagger: DISCARD_STAGGER
      },
      {
        kind: "resource",
        resource: "Sheep",
        fromKind: "player",
        toKind: "discard",
        fromPlayerId: "2",
        hidden: false,
        endScale: 0.72,
        cueName: "resource:travel:out",
        stagger: DISCARD_STAGGER
      }
    ]);
  });

  it("takes a distinct origin for each card in the accepted discard, including duplicates", () => {
    const resources = ["Wood", "Ore", "Wood"];
    const payload = { effectId: "discard:0:turn-6", playerId: "0", resources };
    const slots = resources.map((resource, i) => ({ resource, rect: { left: 40 * i, top: 80 } }));
    const submission = { effectId: payload.effectId, slots };
    expect(buildDiscardTransfers(payload, submission).map(card => card.discardSlot)).toEqual(slots);
    for (const mismatched of [
      { ...payload, effectId: "discard:1:turn-6", playerId: "1" },
      { ...payload, effectId: "discard:0:turn-7" },
      { ...payload, resources: ["Wood", "Wood", "Ore"] },
    ]) {
      expect(buildDiscardTransfers(mismatched, submission).every(card => !card.discardSlot)).toBe(true);
    }
  });

  it("marks robber steal transfers hidden until the stolen resource is visible", () => {
    expect(
      buildRobberStealTransfers({
        payload: { victimId: "1", thiefId: "0" },
        visibleResource: null
      })
    ).toEqual([
      {
        kind: "resource",
        resource: "hidden",
        fromKind: "player",
        toKind: "player",
        fromPlayerId: "1",
        toPlayerId: "0",
        toElementId: "p0-resources",
        hidden: true,
        cueName: "resource:steal"
      }
    ]);

    expect(
      buildRobberStealTransfers({
        payload: { victimId: "1", thiefId: "0" },
        visibleResource: "Ore"
      })[0]
    ).toMatchObject({
      resource: "Ore",
      hidden: false
    });
  });

  it("keeps the committed hand as the previous robber snapshot", () => {
    const committed = new Map([["0", ["Wood"]]]);
    const next = advancePlayerResourceSnapshots({
      currentResourcesByPlayerId: committed,
      playerViewMap: {
        "0": { id: "0", resources: ["Wood", "Ore"] }
      }
    });

    expect(next.previousResourcesByPlayerId).toBe(committed);
    expect(next.currentResourcesByPlayerId).toEqual(
      new Map([["0", ["Wood", "Ore"]]])
    );
    expect(
      getRobberStealVisibleResource({
        payload: { victimId: "1", thiefId: "0" },
        viewerPlayerId: "0",
        previousResourcesByPlayerId: next.previousResourcesByPlayerId,
        currentPlayerViewMap: {
          "0": { id: "0", resources: ["Wood", "Ore"] }
        }
      })
    ).toBe("Ore");
  });
});
