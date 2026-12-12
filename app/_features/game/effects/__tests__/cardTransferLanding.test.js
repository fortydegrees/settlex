import { gsap } from "gsap";
import { afterEach, expect, it, vi } from "vitest";
import { createCardTransferRunner } from "../cardTransfer";
import { buildDiscardTransfers } from "../cardTransferPayloads";

function cardElement() {
  return {
    style: {}, dataset: {}, x: 0, y: 0, rotation: 0, scale: 1, opacity: 1,
    children: [], appendChild(child) { this.children.push(child); }, remove() {},
  };
}

function runTrade(reducedMotion = false, givenCard = {}) {
  const rect = { left: 20, top: 40, width: 44, height: 62 };
  const cards = [];
  vi.stubGlobal("document", { createElement: cardElement });
  vi.stubGlobal("window", { matchMedia: () => ({ matches: reducedMotion }), innerWidth: 900, innerHeight: 700 });
  const run = createCardTransferRunner({
    getLayerEl: () => ({ appendChild: (card) => cards.push(card) }),
    getEndpointEl: () => ({ getBoundingClientRect: () => rect }),
  });
  const slot = () => ({ rect, face: cardElement() });
  const bankSlot = slot();
  const onLanded = vi.fn();
  run({ effectId: "trade", transfers: [
    { kind: "resource", resource: "Ore", toKind: "bank", discardSlot: slot(), ...givenCard },
    { kind: "resource", resource: "Sheep", fromKind: "bank", toKind: "player", toPlayerId: "0", wave: 1, discardSlot: bankSlot },
  ] }, onLanded);
  return { cards, bankSlot, flights: cards.map(card => gsap.getTweensOf(card)[0].parent.pause()), onLanded };
}

afterEach(() => { gsap.globalTimeline.clear(); vi.unstubAllGlobals(); });

it("numbers each discard from its own first card even when two players overlap", () => {
  const cards = [];
  const emitCue = vi.fn();
  vi.stubGlobal("document", { createElement: cardElement });
  vi.stubGlobal("window", { innerWidth: 900, innerHeight: 700 });
  const run = createCardTransferRunner({
    getLayerEl: () => ({ appendChild: card => cards.push(card) }),
    getEndpointEl: () => ({ getBoundingClientRect: () => ({ left: 0, top: 0, width: 44, height: 62 }) }),
    emitCue
  });
  for (const playerId of ["0", "1"]) {
    run({ transfers: buildDiscardTransfers({ playerId, resources: ["Ore", "Ore"] }) });
  }
  const flights = cards.map(card => gsap.getTweensOf(card)[0].parent.pause());
  for (const i of [0, 2, 1, 3]) flights[i].progress(1);
  expect(emitCue.mock.calls).toEqual([0, 0, 1, 1].map(sequenceIndex =>
    ["resource:travel:out", { sequenceIndex }]
  ));
});

it("flies the local icon from its slot and keeps hidden transfers face down", () => {
  const discardSlot = { face: cardElement(), src: "/svgs/icon_ore.svg", rect: { left: 0, top: 0, width: 32, height: 32 } };
  const visible = runTrade(false, { discardSlot });
  expect(visible.cards[0].children[0].src).toBe(discardSlot.src);
  const hidden = runTrade(false, { discardSlot, hidden: true });
  expect(hidden.cards[0].children[0].src).toContain("card_rescardback.svg");
});

it("releases the tray as the last card lands, while its fade is still playing", () => {
  const { flights: [given, received], onLanded } = runTrade();
  given.progress(1);
  expect(onLanded).not.toHaveBeenCalled();
  // The last tween fades the arrived card out.
  const fadeStart = received.recent().startTime();
  received.seek(fadeStart - 0.01, false);
  expect(onLanded).not.toHaveBeenCalled();
  received.seek(fadeStart + 0.01, false);
  expect(onLanded).toHaveBeenCalledOnce();
  received.progress(1);
  expect(onLanded).toHaveBeenCalledOnce();
});

it("leaves the bank face in place and reveals its copy only in the receive wave", () => {
  const { bankSlot, cards, flights: [given, received] } = runTrade();
  expect(bankSlot.face.dataset.discardDeparting).toBeUndefined();
  expect(cards[1].opacity).toBe(0);
  given.progress(1);
  expect(cards[1].opacity).toBe(0);
  received.progress(0.5);
  expect(cards[1].opacity).toBe(1);
  expect(bankSlot.face.dataset.discardDeparting).toBeUndefined();
});

it("settles interrupted and reduced-motion flights", () => {
  const { flights, onLanded } = runTrade();
  flights[0].kill();
  expect(onLanded).not.toHaveBeenCalled();
  flights[1].kill();
  expect(onLanded).toHaveBeenCalledOnce();
  const skipped = runTrade(true);
  expect(skipped.flights).toHaveLength(0);
  expect(skipped.onLanded).toHaveBeenCalledOnce();
});
