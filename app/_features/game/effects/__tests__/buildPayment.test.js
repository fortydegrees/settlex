import { STANDARD_RULESET } from "@settlehex/game-core";
import { describe, expect, it, vi } from "vitest";
import { createEffectBus } from "../EffectBus";
import { registerEffects } from "../registry";
import { getBuildPayment, getPaymentFaces } from "../buildPayment";

const road = { pieceType: "road", playerId: "0", id: 11 };
const receipt = { type: "build:road", actorId: "0", id: 7, data: { edgeId: 11 } };
const state = (...gameLog) => ({ core: { ruleset: STANDARD_RULESET }, gameLog });

describe("payment on a committed purchase", () => {
  it.each([
    ["road", road, receipt],
    ["settlement", { pieceType: "settlement", id: 5 }, { type: "build:settlement", data: { nodeId: 5 } }],
    ["city", { pieceType: "city", id: 0 }, { type: "build:city", data: { nodeId: 0 } }],
    ["devCard", { cardType: "knight" }, { type: "dev:buy", data: { cardType: "knight" } }],
  ])("uses the current %s cost and the buyer's own receipt", (kind, action, entry) => {
    const G = state({ ...receipt, ...entry }, { type: "game:over", id: 8 });
    const event = { playerId: "0", ...action };
    expect(getBuildPayment(G, 0, event)).toEqual({
      kind, playerId: 0, id: 7, cost: STANDARD_RULESET.buildCosts[kind],
    });
    for (const viewer of ["1", null]) {
      expect(getBuildPayment(G, viewer, event)).toEqual({
        id: 7, playerId: "0", backCount: Object.values(STANDARD_RULESET.buildCosts[kind]).reduce((a, b) => a + b),
      });
    }
  });

  it("needs no card face to show the public cost of a masked purchase", () => {
    const G = state({ id: 9, type: "dev:buy", actorId: "1", data: {} });
    G.core.ruleset = { buildCosts: { devCard: { Ore: 2, Wood: 2 } } };
    expect(getBuildPayment(G, "0", { playerId: "1" })).toEqual({ id: 9, playerId: "1", backCount: 4 });
    expect(getBuildPayment(G, "0", { playerId: "2" })).toBeNull();
  });

  it("skips both setup and Road Building, even with an award after the free road", () => {
    expect(getBuildPayment(state(receipt), "0", { ...road, initialPlacement: true })).toBeNull();
    const free = { ...receipt, data: { edgeId: 11, free: true, via: "devCard" } };
    expect(getBuildPayment(state(free, { type: "award:longestRoad", id: 8 }), "0", road)).toBeNull();
    expect(getBuildPayment(state(free), "1", road)).toBeNull();
    expect(getBuildPayment(state(receipt), null, { ...road, initialPlacement: true })).toBeNull();
  });

  it("never pays against a stale or unrelated receipt", () => {
    expect(getBuildPayment(state(), "0", road)).toBeNull();
    expect(getBuildPayment(state(receipt, { type: "turn:end" }), "0", road)).toBeNull();
    expect(getBuildPayment(state(receipt), "0", { ...road, id: 8 })).toBeNull();
    expect(getBuildPayment(state({ ...receipt, actorId: "1" }), "0", road)).toBeNull();
  });

  it("dispatches a custom cost once and unregisters the effect", () => {
    const bus = createEffectBus();
    const buildPayment = vi.fn();
    const stop = registerEffects({ bus, effects: { buildPayment } });
    const G = state(receipt);
    G.core.ruleset = { buildCosts: { road: { Wood: 3 } } };
    const payload = getBuildPayment(G, "0", road);
    const event = { type: "build:payment", effectId: payload.id, payload };
    bus.emit(event);
    bus.emit(event);
    stop();
    bus.emit({ ...event, effectId: 9 });
    expect(buildPayment).toHaveBeenCalledTimes(1);
    expect(buildPayment.mock.calls[0][0].payload.cost).toEqual({ Wood: 3 });
  });
});

it("takes individual cards from the right of a stack and repeats a shared icon origin", () => {
  const face = left => ({ getBoundingClientRect: () => ({ left, width: 40, height: 56 }) });
  const first = face(10), second = face(30), third = face(50), icon = face(90);
  const slots = {
    "p0-Wheat": { querySelectorAll: () => [first, second, third] },
    "p0-Ore": { querySelectorAll: () => [], querySelector: () => icon },
  };
  const payment = { playerId: "0", cost: STANDARD_RULESET.buildCosts.city };
  const faces = getPaymentFaces(payment, id => slots[id]);
  expect(faces.map(f => f.rect.left)).toEqual([50, 30, 90, 90, 90]);
  expect(faces.map(f => f.card)).toEqual([third, second, null, null, null]);
});
