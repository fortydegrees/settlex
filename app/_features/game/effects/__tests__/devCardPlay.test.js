import { describe, expect, it, vi } from "vitest";

const timelineControls = vi.hoisted(() => ({ pendingCompletions: null }));

vi.mock("gsap", () => {
  const makeTimeline = (options = {}) => {
    const pending = timelineControls.pendingCompletions;
    if (pending && options.onComplete) pending.push(options.onComplete);
    const timeline = {
      kill: vi.fn(),
      options,
      duration: () => 0,
      time: () => 0,
      set: vi.fn(() => timeline),
      call: vi.fn((callback) => {
        callback?.();
        return timeline;
      }),
      to: vi.fn(() => {
        if (!pending) options.onComplete?.();
        return timeline;
      })
    };
    return timeline;
  };

  return {
    gsap: {
      quickSetter: (element, property) => (value) => {
        if (property === "css") Object.assign(element.style, value);
        else element.style[property] = value;
      },
      set: vi.fn(),
      to: vi.fn(),
      timeline: vi.fn(makeTimeline)
    }
  };
});

import { gsap } from "gsap";
import {
  LOCAL_FACE_CUE_AT,
  createDevCardPlayRunner,
  getDevCardPlayActorKey,
  getDevCardPlayedScale,
  getDevCardPlayParkPosition,
  getDevCardPlaySourceId
} from "../devCardPlay";
import { getHandDuringParkedDevCardPlay, removeStaleKnightActors } from "../devCardPlayPresentation.js";

const makeElement = (rect) => ({
  style: {},
  dataset: {},
  children: [],
  appendChild(child) {
    this.children.push(child);
    return child;
  },
  querySelector(selector) {
    if (selector !== "img") return null;
    return this.children.find((child) => child.tagName === "IMG") ?? null;
  },
  remove: vi.fn(),
  getBoundingClientRect: () => rect
});

describe("devCardPlay runner", () => {
  it("releases a parked Knight if the match resolves it without a resolve effect", () => {
    const pending = { effectId: "knight-1", playerId: "1", cardType: "knight" };
    const parkedEl = makeElement();
    const resolvingEl = makeElement();
    const intro = { kill: vi.fn() };
    const actors = new Map([
      [pending.effectId, { payload: pending, el: parkedEl, intro }],
      ["knight-2", { payload: { ...pending, playerId: "0" }, el: resolvingEl, resolving: true }],
      ["lab", { payload: { ...pending, debugReplay: true }, el: makeElement() }]
    ]);
    expect(removeStaleKnightActors(actors, pending)).toEqual([]);
    expect(removeStaleKnightActors(actors, null)).toEqual(["1"]);
    expect(parkedEl.remove).toHaveBeenCalledOnce();
    expect(intro.kill).toHaveBeenCalledOnce();
    expect(resolvingEl.remove).not.toHaveBeenCalled();
    expect([...actors.keys()]).toEqual(["knight-2", "lab"]);
  });

  it("keeps an unplayed second Road Building but parks a pending choice card", () => {
    expect(getHandDuringParkedDevCardPlay(["roadBuilding", "knight"], "roadBuilding"))
      .toEqual(["roadBuilding", "knight"]);
    expect(getHandDuringParkedDevCardPlay(["monopoly", "knight", "monopoly"], "monopoly"))
      .toEqual(["knight", "monopoly"]);
  });

  it("moves a played card with its optional slot without replaying its cue", () => {
    const rect = { left: 0, top: 0, width: 52, height: 72 };
    const actorStore = { current: new Map() };
    const emitCue = vi.fn();
    let slot = { centerX: 350, centerY: 200, width: 52 };
    const layer = makeElement(rect);
    vi.stubGlobal("document", {
      hidden: false,
      createElement: tag => ({ ...makeElement(rect), tagName: tag.toUpperCase() }),
    });
    try {
      const run = createDevCardPlayRunner({
        actorStore, layerEl: layer, emitCue,
        getSourceEl: () => makeElement(rect),
        getPerspective: () => "local",
        getMotionPolicy: () => "reduced",
        getPlayedCardSlot: () => slot,
      });
      run({ playerId: "0", effectId: "played", cardType: "knight", phase: "start" });
      expect(gsap.set).toHaveBeenLastCalledWith(layer.children[0], expect.objectContaining({x:298,y:128,scale:.5}));
      const before = emitCue.mock.calls.length;
      slot = { centerX: 610, centerY: 54, width: 39 };
      actorStore.current.get("played").reposition();
      expect(gsap.set).toHaveBeenLastCalledWith(layer.children[0], expect.objectContaining({x:558,y:-18,scale:.375}));
      expect(emitCue).toHaveBeenCalledTimes(before);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("shows the revealed opponent card and emits its cue under reduced motion", () => {
    const rect = { left: 0, top: 0, bottom: 72, width: 52, height: 72 };
    const layer = makeElement(rect);
    const emitCue = vi.fn();
    vi.stubGlobal("document", {
      hidden: false,
      getElementById: () => null,
      createElement: (tag) => ({ ...makeElement(rect), tagName: tag.toUpperCase() }),
    });
    try {
      const run = createDevCardPlayRunner({
        layerEl: layer,
        getSourceEl: () => makeElement(rect),
        getPerspective: () => "opponent",
        getMotionPolicy: () => "reduced",
        emitCue,
      });
      run({ playerId: "1", effectId: "played", cardType: "knight", phase: "start" });
      expect(layer.children[0].querySelector("img").src).toBe("/svgs/cards/development/knight.svg");
      expect(emitCue.mock.calls).toEqual([["devcard:knight:flip"], ["devcard:knight:face"]]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("sounds an opponent's card as its face turns up", () => {
    const rect = { left: 0, top: 0, bottom: 72, width: 52, height: 72 };
    const layer = makeElement(rect);
    const faceShowing = [];
    const emitCue = vi.fn((name) => {
      faceShowing.push([name, layer.children[0].querySelector("img").src]);
    });
    vi.stubGlobal("document", {
      hidden: false,
      getElementById: () => null,
      createElement: (tag) => ({ ...makeElement(rect), tagName: tag.toUpperCase() }),
    });
    try {
      const run = createDevCardPlayRunner({
        layerEl: layer,
        getSourceEl: () => makeElement(rect),
        getPerspective: () => "opponent",
        getMotionPolicy: () => "full",
        emitCue,
      });
      run({ playerId: "1", effectId: "played", cardType: "monopoly", phase: "start" });
      expect(faceShowing).toEqual([
        ["devcard:monopoly:flip", "/svgs/cards/development/card_devcardback.svg"],
        ["devcard:monopoly:face", "/svgs/cards/development/monopoly.svg"]
      ]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("sounds your own card once it has popped out of your hand", () => {
    const rect = { left: 0, top: 0, bottom: 72, width: 52, height: 72 };
    const layer = makeElement(rect);
    const emitCue = vi.fn();
    vi.stubGlobal("document", {
      hidden: false,
      getElementById: () => null,
      createElement: (tag) => ({ ...makeElement(rect), tagName: tag.toUpperCase() }),
    });
    try {
      const run = createDevCardPlayRunner({
        layerEl: layer,
        getSourceEl: () => makeElement(rect),
        getPerspective: () => "local",
        getMotionPolicy: () => "full",
        emitCue,
      });
      gsap.timeline.mockClear();
      run({ playerId: "0", effectId: "played", cardType: "yearOfPlenty", phase: "start" });
      expect(emitCue.mock.calls).toEqual([
        ["devcard:yearOfPlenty:play"],
        ["devcard:yearOfPlenty:face"]
      ]);
      const intro = gsap.timeline.mock.results[0].value;
      expect(intro.call).toHaveBeenCalledWith(expect.any(Function), null, LOCAL_FACE_CUE_AT);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("launches the local card from its pressed face, then parks it over the hand", () => {
    const dock = { left: 400, top: 700, width: 180, height: 80 };
    const face = { left: 516, top: 694, width: 52, height: 72 };
    const layer = makeElement();
    vi.stubGlobal("document", {
      hidden: false,
      createElement: (tag) => ({ ...makeElement(), tagName: tag.toUpperCase() }),
    });
    try {
      const run = createDevCardPlayRunner({
        layerEl: layer,
        getSourceEl: () => makeElement(dock),
        getPerspective: () => "local",
      });
      run({ payload: { phase: "start", playerId: "0", cardType: "knight" }, localCardRect: face });
      const [actor, start] = gsap.set.mock.lastCall;
      const width = parseFloat(actor.style.width);
      const height = parseFloat(actor.style.height);
      expect(start.x + width / 2).toBe(face.left + face.width / 2);
      expect(start.y + height / 2).toBe(face.top + face.height / 2);
      expect(start.scale * width).toBe(face.width);
      expect(start.opacity).toBe(1);
      const park = gsap.timeline.mock.results.at(-1).value.to.mock.calls[0][1];
      expect(park.x + width / 2).toBe(dock.left + dock.width / 2);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("uses the local dev-card shell anchor for the local start perspective", () => {
    expect(
      getDevCardPlaySourceId({
        playerId: "0",
        cardType: "knight",
        perspective: "local"
      })
    ).toBe("p0-devcards");
  });

  it("uses the generic dev stack anchor for opponent presentation", () => {
    expect(
      getDevCardPlaySourceId({
        playerId: "1",
        cardType: "knight",
        perspective: "opponent"
      })
    ).toBe("p1-devcards");
  });

  it("parks local and opponent played Knight cards at native played size", () => {
    const sourceRect = { left: 100, top: 200, width: 52, height: 72, bottom: 272 };
    const localPark = getDevCardPlayParkPosition({
      sourceRect,
      perspective: "local"
    });
    const opponentPark = getDevCardPlayParkPosition({
      sourceRect,
      perspective: "opponent"
    });

    expect(getDevCardPlayedScale("local")).toBe(1);
    expect(getDevCardPlayedScale("opponent")).toBe(1);
    expect(localPark.x).toBe(74);
    expect(localPark.y + 144).toBeLessThan(sourceRect.top);
    expect(opponentPark.y).toBeGreaterThan(sourceRect.bottom);
  });

  it.each(["local", "opponent"])("keeps the visible %s card inside the phone, clear of controls", perspective => {
    const sourceRect = { left: 301, top: 507, width: 46, height: 58, bottom: 565 };
    const scale = getDevCardPlayedScale(perspective, 320);
    const park = getDevCardPlayParkPosition({
      sourceRect, perspective, viewportWidth: 320, dockTop: 434,
    });
    expect(scale).toBeLessThan(1);
    expect(park.x + 52 + 52 * scale).toBeLessThanOrEqual(312);
    if (perspective === "local") expect(park.y + 72 + 72 * scale).toBeLessThan(434);
  });

  it("keeps a local played choice card above the attached resource drawer", () => {
    const source = makeElement({ left: 320, top: 704, width: 46, height: 58, bottom: 762 });
    const layer = makeElement();
    const afterPaint = vi.fn();
    let drawer = null;
    vi.stubGlobal("document", {
      hidden: false,
      documentElement: { clientWidth: 390 },
      createElement: (tag) => ({ ...makeElement(), tagName: tag.toUpperCase() }),
    });
    try {
      const run = createDevCardPlayRunner({
        layerEl: layer,
        getSourceEl: () => source,
        getTargetEl: () => drawer,
        getPerspective: () => "local",
        getMotionPolicy: () => "reduced",
        afterPaint,
      });
      run({ playerId: "0", cardType: "monopoly", phase: "start" });
      expect(afterPaint).toHaveBeenCalledOnce();

      drawer = makeElement({ top: 583 });
      afterPaint.mock.calls[0][0]();

      const [actor, parked] = gsap.set.mock.lastCall;
      expect(actor).toBe(layer.children[0]);
      expect(parked.y + 72 + 72 * parked.scale).toBeLessThan(583);
      expect(parked.x + 52 + 52 * parked.scale).toBeLessThan(390);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it.each(["knight", "roadBuilding", "monopoly", "yearOfPlenty"])(
    "waits for the opponent's face before resolving a quick %s play", cardType => {
      const rect = { left: 80, top: 30, width: 52, height: 72, bottom: 102 };
      const layer = makeElement(rect);
      const store = { current: new Map() };
      vi.stubGlobal("document", {
        hidden: false, getElementById: () => null,
        createElement: tag => ({ ...makeElement(rect), tagName: tag.toUpperCase() }),
      });
      try {
        const run = createDevCardPlayRunner({
          layerEl: layer, actorStore: store, getPerspective: () => "opponent",
          getSourceEl: () => makeElement(rect), getTargetEl: () => makeElement(rect),
        });
        const payload = { playerId: "1", effectId: "fast", cardType };
        run({ ...payload, phase: "start" });
        const { intro } = store.current.get("fast");
        intro.duration = () => 1.3;
        intro.time = () => .1;
        gsap.timeline.mockClear();
        timelineControls.pendingCompletions = [];
        run({ ...payload, phase: "resolve", resources: ["Ore"], resource: "Ore", transfers: [] });
        expect(gsap.timeline.mock.results.length).toBeGreaterThan(0);
        for (const { value } of gsap.timeline.mock.results) {
          expect(value.options.delay ?? 0).toBeGreaterThanOrEqual(1.2);
        }
      } finally {
        timelineControls.pendingCompletions = null;
        vi.unstubAllGlobals();
      }
    }
  );

  it("parks a start actor and resolves it to the Largest Army target", () => {
    const previousDocument = global.document;
    const layer = makeElement({ left: 0, top: 0, width: 0, height: 0 });
    const source = makeElement({ left: 100, top: 200, width: 52, height: 72, bottom: 272 });
    const target = makeElement({ left: 20, top: 30, width: 70, height: 28 });
    const onStart = vi.fn();
    const onResolveComplete = vi.fn();

    global.document = {
      hidden: false,
      createElement: () => makeElement({ left: 0, top: 0, width: 0, height: 0 }),
      getElementById: (id) => {
        if (id === "p0-devcards") return source;
        if (id === "p0-largest-army") return target;
        return null;
      }
    };

    try {
      const actorStore = { current: new Map() };
      const run = createDevCardPlayRunner({
        layerEl: layer,
        getPerspective: () => "local",
        getMotionPolicy: () => "full",
        actorStore,
        onStart,
        onResolveComplete
      });
      const payload = {
        effectId: "devcard:knight:0:turn-1",
        playerId: "0",
        cardType: "knight",
        phase: "start"
      };

      run(payload);

      expect(onStart).toHaveBeenCalledWith(payload);
      expect(actorStore.current.has(getDevCardPlayActorKey(payload))).toBe(true);
      expect(layer.children).toHaveLength(1);
      expect(layer.children[0].style.filter).toContain("drop-shadow");

      const resolved = { ...payload, phase: "resolve" };
      const onAwardComplete = vi.fn();
      run({ payload: resolved, onAwardComplete });

      expect(onResolveComplete).toHaveBeenCalledWith(resolved, onAwardComplete);
      expect(onAwardComplete).not.toHaveBeenCalled();
      expect(actorStore.current.has(getDevCardPlayActorKey(payload))).toBe(false);
    } finally {
      if (previousDocument === undefined) {
        delete global.document;
      } else {
        global.document = previousDocument;
      }
    }
  });

  it("keeps a zero-resource Monopoly result on the card with no resource leaving a hand", () => {
    const rect = { left: 100, top: 600, width: 52, height: 72, bottom: 672 };
    const layer = makeElement(rect);
    const emitCue = vi.fn();
    vi.stubGlobal("document", {
      hidden: false,
      createElement: tag => ({ ...makeElement(rect), tagName: tag.toUpperCase() }),
    });
    try {
      const run = createDevCardPlayRunner({
        layerEl: layer, emitCue, getPerspective: () => "local", getSourceEl: () => makeElement(rect),
      });
      const card = { playerId: "0", cardType: "monopoly" };
      run({ ...card, phase: "start" });
      run({ ...card, phase: "resolve", resource: "Ore", totalTransferred: 0, transfers: [] });
      expect(layer.children).toHaveLength(1);
      const badge = layer.children[0].children.at(-1);
      expect(badge.children.at(-1).textContent).toBe("×0");
      expect(emitCue).not.toHaveBeenCalledWith("resource:travel:out");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("reveals the payout after the last resource card lands", () => {
    const previousDocument = global.document;
    const layer = makeElement({ left: 0, top: 0, width: 0, height: 0 });
    const source = makeElement({ left: 100, top: 200, width: 52, height: 72, bottom: 272 });
    const onResolveComplete = vi.fn();
    const onPayoutComplete = vi.fn();

    global.document = {
      hidden: false,
      createElement: () => makeElement({ left: 0, top: 0, width: 0, height: 0 }),
      getElementById: (id) => {
        if (id === "p0-devcards") return source;
        if (id === "p0-Wood") return makeElement({ left: 20, top: 30, width: 44, height: 44 });
        return null;
      }
    };

    try {
      const actorStore = { current: new Map() };
      const run = createDevCardPlayRunner({
        layerEl: layer,
        getPerspective: () => "local",
        getMotionPolicy: () => "full",
        actorStore,
        onResolveComplete
      });
      const payload = {
        effectId: "devcard:yearOfPlenty:0:turn-1",
        playerId: "0",
        cardType: "yearOfPlenty",
        phase: "start"
      };

      run(payload);
      const pending = [];
      timelineControls.pendingCompletions = pending;
      run({
        payload: { ...payload, phase: "resolve", resources: ["Wood", "Wood"] },
        onComplete: onPayoutComplete
      });

      const [firstCardLands, secondCardLands, spentCardExits] = pending;
      expect(onPayoutComplete).not.toHaveBeenCalled();
      firstCardLands();
      expect(layer.children[1].remove).not.toHaveBeenCalled();
      expect(onPayoutComplete).not.toHaveBeenCalled();
      secondCardLands();
      expect(layer.children[1].remove).toHaveBeenCalledOnce();
      expect(onPayoutComplete).toHaveBeenCalledOnce();
      expect(onResolveComplete).not.toHaveBeenCalled();
      spentCardExits();
      expect(onResolveComplete).toHaveBeenCalledOnce();
      expect(onPayoutComplete).toHaveBeenCalledOnce();
      expect(actorStore.current.has(getDevCardPlayActorKey(payload))).toBe(false);
      expect(layer.children.length).toBeGreaterThanOrEqual(1);
    } finally {
      timelineControls.pendingCompletions = null;
      if (previousDocument === undefined) {
        delete global.document;
      } else {
        global.document = previousDocument;
      }
    }
  });

  it.each([
    ["local", ["Wood", "Ore"], "cards"],
    ["local", ["Wood", "Wood"], "icons"],
    ["opponent", ["Wood", "Ore"], "icons"],
  ])("starts a %s Plenty payout at its visible source and lands each card in its hand", (perspective, resources, resourceDisplay) => {
    const shell = { left: 720, top: 480, width: 52, height: 72 };
    const origins = new Map([
      ["Wood", { left: 200, top: 300, width: 44, height: 44 }],
      ["Ore", { left: 400, top: 300, width: 44, height: 44 }],
    ]);
    const hand = { Wood: 250, Ore: 460 };
    const layer = makeElement(shell);
    vi.stubGlobal("document", {
      hidden: false,
      createElement: () => makeElement(shell),
      getElementById: () => null,
    });
    try {
      gsap.set.mockClear();
      gsap.timeline.mockClear();
      const run = createDevCardPlayRunner({
        layerEl: layer,
        getPerspective: () => perspective,
        resourceDisplay, themeId: "emoji",
        getSourceEl: (_, id) => id === "p0-devcards" ? makeElement(shell)
          : makeElement({ left: hand[id.slice(3)], top: 500, width: 44, height: 44 }),
      });
      run({ payload: { phase: "resolve", cardType: "yearOfPlenty", playerId: "0", resources }, plentyOrigins: origins });
      // A reconnect can deliver just the result of an already open picker.
      const [, parked] = gsap.set.mock.calls[0];
      if (perspective === "local") expect(parked.y + 144).toBeLessThan(shell.top);
      resources.forEach((resource, index) => {
        const [card, start] = gsap.set.mock.calls[index + 1];
        expect(card).toBe(layer.children[index + 1]);
        const prefix = resourceDisplay === "cards" ? "/svgs/cards/resource/card_" : "/svgs/palette-themes/emoji/icon_";
        expect(card.children[0].src).toBe(`${prefix}${resource.toLowerCase()}.svg`);
        const rect = perspective === "local" ? origins.get(resource)
          : { left: parked.x, top: parked.y, width: 104, height: 144 };
        expect(start.x).toBe(rect.left + rect.width / 2 - 22);
        expect(start.y).toBe(rect.top + rect.height / 2 - 31);
        const tweens = gsap.timeline.mock.results[index].value.to.mock.calls.map(([, tween]) => tween);
        if (perspective === "local") {
          const offset = resources[0] === resources[1] ? (index ? 12 : -12) : 0;
          expect(tweens[0].x).toBe(start.x + offset);
        }
        const travel = tweens.find(tween => tween.ease === "power2.inOut");
        hand[resource] += 28;
        travel.onUpdate.call({ ratio: 1 });
        expect(card.style.x).toBe(hand[resource]);
        expect(card.style.y).toBe(491);
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
