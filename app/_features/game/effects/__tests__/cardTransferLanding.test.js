import { gsap } from "gsap";
import { afterEach, expect, it, vi } from "vitest";
import { createCardTransferRunner } from "../cardTransfer";
import { buildDevCardBuyTransfer, buildDiscardTransfers } from "../cardTransferPayloads";
import { createResourceDistributionRunner } from "../resourceDistribution";
import { syncResourceFlightDisplay } from "../resourceFlight";

function cardElement() {
  return {
    style: {}, dataset: {}, x: 0, y: 0, rotation: 0, scale: 1, opacity: 1,
    children: [], appendChild(child) { this.children.push(child); }, remove() {},
  };
}

function runTrade(reducedMotion = false, givenCard = {}, resourceDisplay = "cards") {
  const rect = { left: 20, top: 40, width: 44, height: 62 };
  const cards = [];
  vi.stubGlobal("document", { createElement: cardElement });
  vi.stubGlobal("window", { matchMedia: () => ({ matches: reducedMotion }), innerWidth: 900, innerHeight: 700 });
  const run = createCardTransferRunner({
    resourceDisplay, themeId: "emoji",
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

it("lands a face-down purchase on the buyer's hand after the turn controls disappear", () => {
  const layer = cardElement();
  const rect = { left: 504, top: 43, width: 52, height: 72 };
  vi.stubGlobal("document", { createElement: cardElement });
  vi.stubGlobal("window", { innerWidth: 1440, innerHeight: 900 });
  const run = createCardTransferRunner({
    getLayerEl: () => layer,
    getEndpointEl: (_, id) => id === "p0-devcards" && { getBoundingClientRect: () => rect },
  });
  const landed = vi.fn();
  run({ transfers: buildDevCardBuyTransfer({ playerId: "0" }) }, landed);
  const [card] = layer.children;
  const flight = gsap.getTweensOf(card)[0].parent.pause();
  flight.progress(0.5);
  expect(landed).not.toHaveBeenCalled();
  rect.left -= 80;
  rect.top -= 8;
  flight.progress(1);
  expect(parseFloat(card.x)).toBeCloseTo(rect.left);
  expect(parseFloat(card.y)).toBeCloseTo(rect.top);
  expect(landed).toHaveBeenCalledOnce();
});

function runFirstPayout() {
  const layer = cardElement();
  const position = { left: 90, top: 240, width: 36, height: 50 };
  const spot = { getBoundingClientRect: () => position, dataset: { firstArrival: "true" } };
  const slot = { querySelector: () => spot };
  vi.stubGlobal("document", {
    createElement: () => ({ ...cardElement(), remove: vi.fn() }),
    getElementById: () => slot,
  });
  const onLanded = vi.fn();
  const run = createResourceDistributionRunner({
    layerEl: layer, resourceDisplay: "cards",
    getLayout: () => ({ size: 100, center: [0, 0], containerWidth: 800 }),
    getBoardRect: () => ({ left: 0, top: 0, width: 800 }),
  });
  run(["Wood", "Ore"].map(resource => ({ coordinate: [0, 0, 0], playerID: 0, resource })), onLanded);
  const flights = layer.children.map(el => gsap.getTweensOf(el)[0].parent.pause());
  return { cards: layer.children, flights, onLanded, position, spot };
}

it("keeps the first payout visible until the whole hand takes over, without delaying the log", () => {
  const { cards: [wood, ore], flights: [first, last], onLanded, position } = runFirstPayout();
  first.progress(1);
  expect(wood.opacity).toBe(1);
  expect(wood.remove).not.toHaveBeenCalled();
  expect(onLanded).not.toHaveBeenCalled();
  last.progress(1);
  expect(onLanded).toHaveBeenCalledOnce();
  expect(ore.opacity).toBe(1);
  expect(wood.scale * parseFloat(wood.style.width)).toBeCloseTo(position.width);
  gsap.getTweensOf(wood).forEach(tween => tween.progress(1));
  expect(wood.remove).toHaveBeenCalledOnce();
  expect(ore.remove).toHaveBeenCalledOnce();
  expect(onLanded).toHaveBeenCalledOnce();
});

it("clears waiting cards when the rest of the payout is interrupted", () => {
  const { cards, flights: [first, last], onLanded } = runFirstPayout();
  first.progress(1);
  last.progress(0.5).kill();
  expect(onLanded).toHaveBeenCalledOnce();
  for (const card of cards) expect(card.remove).toHaveBeenCalledOnce();
});

it("uses the normal fade if the empty hand is gone by the time the cards land", () => {
  const { cards, flights, onLanded, spot } = runFirstPayout();
  flights.forEach(flight => flight.progress(0.5));
  delete spot.dataset.firstArrival;
  flights.forEach(flight => flight.progress(1));
  expect(onLanded).toHaveBeenCalledOnce();
  for (const card of cards) {
    expect(card.opacity).toBe(0);
    expect(card.remove).toHaveBeenCalledOnce();
  }
});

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

it.each([
  ["cards", "/svgs/icon_ore.svg", "/svgs/cards/resource/card_ore.svg"],
  ["icons", "/svgs/cards/resource/card_ore.svg", "/svgs/palette-themes/emoji/icon_ore.svg"],
])("uses the current %s preference when a submission captured the other display", (display, src, expected) => {
  const discardSlot = { face: cardElement(), src, rect: { left: 0, top: 0, width: 32, height: 32 } };
  const visible = runTrade(false, { discardSlot }, display);
  expect(visible.cards[0].children[0].src).toBe(expected);
  expect(discardSlot.face.dataset.discardDeparting).toBe("trade");
});

it("updates visible flights and a queued steal without exposing a masked card or restarting the flight", () => {
  const layer = {
    ...cardElement(),
    querySelectorAll: () => layer.children.map(card => card.children[0]).filter(img => img.dataset.resourceFlight),
  };
  vi.stubGlobal("document", { createElement: cardElement });
  const run = createCardTransferRunner({
    getLayerEl: () => layer,
    getEndpointEl: () => ({ getBoundingClientRect: () => ({ left: 0, top: 0, width: 40, height: 40 }) }),
    themeId: "emoji",
  });
  const transfer = { kind: "resource", resource: "Ore", fromKind: "player", fromPlayerId: "1", toKind: "player", toPlayerId: "0" };
  const landed = vi.fn();
  run({ transfers: [transfer, { ...transfer, hidden: true }] }, landed);
  const [shown, hidden] = layer.children.map(card => card.children[0]);
  const timelines = layer.children.map(card => gsap.getTweensOf(card)[0].parent.pause().progress(0.5));
  expect(shown.src).toContain("icon_ore.svg");
  expect(hidden.dataset.resourceFlight).toBeUndefined();
  syncResourceFlightDisplay(layer, "cards", "emoji");
  expect(shown.src).toContain("card_ore.svg");
  expect(hidden.src).toContain("card_rescardback.svg");
  expect(landed).not.toHaveBeenCalled();
  run({ transfers: [transfer] });
  const delayed = layer.children[2].children[0];
  expect(delayed.src).toContain("card_ore.svg");
  syncResourceFlightDisplay(layer, "icons", "emoji");
  expect(delayed.src).toContain("icon_ore.svg");
  expect(shown.src).toContain("icon_ore.svg");
  expect(hidden.src).toContain("card_rescardback.svg");
  timelines.forEach(timeline => timeline.progress(1));
  expect(landed).toHaveBeenCalledOnce();
});

it.each([
  ["cards", "/svgs/cards/resource/card_sheep.svg"],
  ["icons", "/svgs/palette-themes/emoji/icon_sheep.svg"],
])("uses %s for visible transfers without a captured face", (display, src) => {
  const { cards } = runTrade(false, { hidden: true }, display);
  expect(cards[0].children[0].src).toContain("card_rescardback.svg");
  expect(cards[1].children[0].src).toBe(src);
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
  const withoutTray = runTrade(true, { discardSlot: null, fromKind: "player", fromPlayerId: "0" });
  expect(withoutTray.flights).toHaveLength(0);
  expect(withoutTray.onLanded).toHaveBeenCalledOnce();
});
