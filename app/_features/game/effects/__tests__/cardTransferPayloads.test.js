import { describe, expect, it } from "vitest";
import {
  DISCARD_STAGGER,
  TRADE_GIVE_STAGGER,
  buildDevCardBuyTransfer,
  buildDiscardTransfers,
  buildMaritimeTradeTransfers,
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
