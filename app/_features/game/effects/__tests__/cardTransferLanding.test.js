import { gsap } from "gsap";
import { afterEach, expect, it, vi } from "vitest";
import { createCardTransferRunner } from "../cardTransfer";
import { playBuildPayment } from "../buildPayment";
import { buildDevCardBuyTransfer, buildDiscardTransfers, presentDevCardPurchase } from "../cardTransferPayloads";
import { createResourceDistributionRunner } from "../resourceDistribution";
import { syncResourceFlightDisplay } from "../resourceFlight";
import { getOpponentDevStack } from "../opponentDraws";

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

it("lifts only the front backs beside the hand and removes the group on interrupt", () => {
  const layer = cardElement();
  const backs = [12, 20, 28, 36, 44, 52].map(left => ({
    getBoundingClientRect: () => ({ left, top: 20, width: 52, height: 72 }),
  }));
  vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
  vi.stubGlobal("document", {
    getElementById: id => id === "p0-resources" && { querySelectorAll: () => backs },
    createElement: () => ({ ...cardElement(), setAttribute() {}, remove: vi.fn() }),
  });
  playBuildPayment(layer, { playerId: "0", backCount: 3 });
  const [group] = layer.children;
  expect(group.children.map(card => card.x)).toEqual([36, 44, 52]);
  const flight = gsap.getTweensOf(group)[0].parent.pause();
  flight.progress(.8);
  for (const card of group.children) {
    expect(card.children[0].src).toContain("card_rescardback.svg");
    expect(card.children[0].dataset.resourceFlight).toBeUndefined();
    expect(card.y).toBeGreaterThan(20);
    expect(card.y).toBeLessThan(20 + 72);
  }
  flight.kill();
  expect(group.remove).toHaveBeenCalledOnce();
});

function publicDraws(reducedMotion = false) {
  const layer = cardElement();
  const slots = new Map();
  const stack = {
    getBoundingClientRect: () => ({ left: 100, top: 20, width: 90, height: 72 }),
    querySelector: selector => slots.get(selector),
  };
  let draws = [];
  const emitCue = vi.fn();
  vi.stubGlobal("document", { createElement: () => ({ ...cardElement(), remove: vi.fn() }) });
  vi.stubGlobal("window", { innerWidth: 900, innerHeight: 640, matchMedia: () => ({ matches: reducedMotion }) });
  const run = createCardTransferRunner({
    getLayerEl: () => layer,
    getEndpointEl: () => stack,
    setOpponentDraws: update => { draws = update(draws); },
    emitCue,
  });
  return {
    emitCue, layer, slots,
    view: (count, seq, playerId = "0") => getOpponentDevStack(count, draws, playerId, seq),
    buy: (effectId, onComplete, isDuel = false) => {
      const payload = { playerId: "0", cardType: "victoryPoint" };
      presentDevCardPurchase({ payload, effectId, onComplete, isDuel }, "1", null, run);
      const card = layer.children.at(-1);
      if (card) return { card, timeline: gsap.getTweensOf(card)[0].parent.pause() };
    },
  };
}

it("shows only a back in the centre of a duel, then lands it before completing a win", () => {
  const { buy, layer, view, emitCue, slots } = publicDraws();
  const complete = vi.fn();
  const { card, timeline } = buy(12, complete, true);
  const width = parseFloat(card.style.width);
  const height = parseFloat(card.style.height);
  timeline.progress(.45);
  expect(width).toBeGreaterThan(2 * 52);
  expect(parseFloat(card.x) + width / 2).toBeCloseTo(450);
  expect(Math.abs(parseFloat(card.y) + height / 2 - 320)).toBeLessThan(8);
  expect(layer.children.flatMap(el => el.children.map(img => img.src))).toEqual([
    expect.stringContaining("card_devcardback.svg"),
  ]);
  expect(view(1, 12)).toEqual({ count: 0, arrivals: [] });
  expect(emitCue).not.toHaveBeenCalled();
  timeline.progress(.8);
  expect(emitCue.mock.calls).toEqual([["devcard:buy:public"]]);
  expect(view(1, 12)).toEqual({ count: 0, arrivals: [12] });
  slots.set('[data-draw-slot="12"]', { getBoundingClientRect: () =>
    ({ left: 136, top: 26, width: 39, height: 54 }) });
  expect(complete).not.toHaveBeenCalled();
  timeline.progress(1);
  expect(parseFloat(card.x) + width / 2).toBeCloseTo(155.5);
  expect(parseFloat(card.y) + height / 2).toBeCloseTo(53);
  expect(parseFloat(card.scaleX) * width).toBeCloseTo(39, 1);
  expect(view(1, 12)).toEqual({ count: 1, arrivals: [] });
  expect(complete).toHaveBeenCalledOnce();
  for (const el of layer.children) expect(el.remove).toHaveBeenCalledOnce();
});

it("keeps a second duel draw out of the centre until the first moves away", () => {
  const { buy, layer, view } = publicDraws();
  const first = buy(1, null, true);
  first.timeline.progress(.4);
  const second = buy(2, null, true);
  second.timeline.time(.3);
  expect(first.card.opacity).toBe(1);
  expect(second.card.opacity).toBe(0);
  first.timeline.progress(1);
  second.timeline.progress(.65);
  expect(second.card.opacity).toBe(1);
  expect(view(2, 2).count).toBe(1);
  second.timeline.kill();
  expect(view(2, 2)).toEqual({ count: 2, arrivals: [] });
  for (const el of layer.children) expect(el.remove).toHaveBeenCalledOnce();
});

it("holds the public count, makes room on approach and lands at the moving slot's size", () => {
  const { buy, view, slots } = publicDraws();
  const complete = vi.fn();
  const { timeline, card } = buy(12, complete);
  expect(view(3, 11).count).toBe(3);
  expect(view(4, 12)).toEqual({ count: 3, arrivals: [] });
  expect(view(4, 12, "1").count).toBe(4);
  timeline.progress(.68);
  expect(view(4, 12)).toEqual({ count: 3, arrivals: [12] });
  slots.set('[data-draw-slot="12"]', { getBoundingClientRect: () =>
    ({ left: 136, top: 26, width: 39, height: 54 }) });
  expect(complete).not.toHaveBeenCalled();
  timeline.progress(1);
  expect(parseFloat(card.x) + 26).toBeCloseTo(155.5);
  expect(parseFloat(card.y) + 36).toBeCloseTo(53);
  expect(parseFloat(card.scaleX)).toBeCloseTo(.75);
  expect(parseFloat(card.scaleY)).toBeCloseTo(.75);
  expect(view(4, 12)).toEqual({ count: 4, arrivals: [] });
  expect(complete).toHaveBeenCalledOnce();
});

it("releases only the arriving draw when two cards are in flight, including interruption", () => {
  const { buy, view } = publicDraws();
  const first = buy(1);
  expect(view(1, 1).count).toBe(0);
  const release = vi.fn();
  const second = buy(2, release);
  first.timeline.progress(.8);
  second.timeline.progress(.65);
  expect(view(2, 2)).toEqual({ count: 0, arrivals: [1, 2] });
  first.timeline.progress(1);
  expect(view(2, 2)).toEqual({ count: 1, arrivals: [2] });
  second.timeline.kill();
  expect(view(2, 2)).toEqual({ count: 2, arrivals: [] });
  expect(release).toHaveBeenCalledOnce();
});

it("keeps the public cue and releases a winning draw immediately with reduced motion", () => {
  const { buy, view, layer, emitCue } = publicDraws(true);
  const complete = vi.fn();
  buy(12, complete, true);
  expect(layer.children).toHaveLength(0);
  expect(view(1, 12).count).toBe(1);
  expect(emitCue).toHaveBeenCalledWith("devcard:buy:public");
  expect(complete).toHaveBeenCalledOnce();
});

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

function runPayout(opponent) {
  const layer = cardElement();
  const position = { left: 90, top: 240, width: 36, height: 50 };
  const spot = { getBoundingClientRect: () => position, dataset: { resourceArrival: "0", firstArrival: "true" } };
  const slot = { querySelector: () => spot };
  vi.stubGlobal("document", {
    createElement: () => ({ ...cardElement(), remove: vi.fn() }),
    getElementById: id => id === "p1-resources" ? opponent : id.startsWith("p1-") ? null : slot,
  });
  const onLanded = vi.fn();
  const run = createResourceDistributionRunner({
    layerEl: layer, resourceDisplay: "cards",
    getLayout: () => ({ size: 100, center: [0, 0], containerWidth: 800 }),
    getBoardRect: () => ({ left: 0, top: 0, width: 800 }),
  });
  run(["Wood", "Ore"].map((resource, i) => ({ coordinate: [0, 0, 0], playerID: opponent ? i : 0, resource })), onLanded);
  const flights = layer.children.map(el => gsap.getTweensOf(el)[0].parent.pause());
  return { cards: layer.children, flights, onLanded, position, spot };
}

it("fits a later payout to a moving face and to one public back, even when larger than the flight", () => {
  const front = { left: 182, top: 52, width: 48, height: 66 };
  const opponent = {
    getBoundingClientRect: () => ({ left: 130, top: 52, width: 100, height: 66 }),
    querySelector: selector => selector === "[data-stack-front]" && { getBoundingClientRect: () => front },
  };
  const { cards, flights, position, spot } = runPayout(opponent);
  spot.dataset = { resourceAnchor: "" };
  flights.forEach(flight => flight.progress(.8));
  position.width = 32;
  front.left += 10;
  flights.forEach(flight => flight.progress(1));
  for (const [i, rect] of [position, front].entries()) {
    const el = cards[i];
    const width = parseFloat(el.style.width);
    expect(parseFloat(el.x) + width / 2).toBeCloseTo(rect.left + rect.width / 2);
    expect(parseFloat(el.scaleX) * width).toBeCloseTo(rect.width, 1);
    expect(parseFloat(el.scaleY)).toBeCloseTo(parseFloat(el.scaleX));
  }
});

it("keeps the first payout visible until the whole hand takes over, without delaying the log", () => {
  const { cards: [wood, ore], flights: [first, last], onLanded, position } = runPayout();
  first.progress(1);
  expect(wood.opacity).toBe(1);
  expect(wood.remove).not.toHaveBeenCalled();
  expect(onLanded).not.toHaveBeenCalled();
  last.progress(1);
  expect(onLanded).toHaveBeenCalledOnce();
  expect(ore.opacity).toBe(1);
  expect(parseFloat(wood.scaleX) * parseFloat(wood.style.width)).toBeCloseTo(position.width, 1);
  gsap.getTweensOf(wood).forEach(tween => tween.progress(1));
  expect(wood.remove).toHaveBeenCalledOnce();
  expect(ore.remove).toHaveBeenCalledOnce();
  expect(onLanded).toHaveBeenCalledOnce();
});

it("clears waiting cards when the rest of the payout is interrupted", () => {
  const { cards, flights: [first, last], onLanded } = runPayout();
  first.progress(1);
  last.progress(0.5).kill();
  expect(onLanded).toHaveBeenCalledOnce();
  for (const card of cards) expect(card.remove).toHaveBeenCalledOnce();
});

it("uses the normal fade if the card slot is gone by the time the cards land", () => {
  const { cards, flights, onLanded, spot } = runPayout();
  flights.forEach(flight => flight.progress(0.5));
  spot.dataset = {};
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

it.each(["cards", "icons"])("lands a bank transfer on the current %s target", display => {
  const layer = cardElement();
  const rect = { left: 245, top: 88, width: 32, height: 44 };
  const face = { getBoundingClientRect: () => rect, dataset: { resourceArrival: "0" } };
  const slot = {
    querySelector: () => display === "cards" ? face : null,
    getBoundingClientRect: () => rect,
  };
  vi.stubGlobal("document", { createElement: cardElement });
  vi.stubGlobal("window", { innerWidth: 390, innerHeight: 699 });
  const run = createCardTransferRunner({ getLayerEl: () => layer, getEndpointEl: () => slot, resourceDisplay: display });
  run({ transfers: [{ kind: "resource", resource: "Wood", fromKind: "bank", toKind: "player", toPlayerId: "0" }] });
  const [card] = layer.children;
  const timeline = gsap.getTweensOf(card)[0].parent.pause().progress(.6);
  rect.width = 48;
  rect.left += 20;
  timeline.progress(1);
  const width = parseFloat(card.style.width);
  expect(parseFloat(card.x) + width / 2).toBeCloseTo(rect.left + rect.width / 2);
  expect(parseFloat(card.scaleX)).toBeCloseTo(display === "cards" ? rect.width / width : .88);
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
