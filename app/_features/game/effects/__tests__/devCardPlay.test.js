import { describe, expect, it, vi } from "vitest";

const timelineControls = vi.hoisted(() => ({ pendingCompletions: null }));

vi.mock("gsap", () => {
  const makeTimeline = (options = {}) => {
    const pending = timelineControls.pendingCompletions;
    if (pending && options.onComplete) pending.push(options.onComplete);
    const timeline = {
      kill: vi.fn(),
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
      quickSetter: (element, property) => (value) => { element.style[property] = value; },
      set: vi.fn(),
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
    expect(localPark.y).toBeCloseTo(23.68);
    expect(opponentPark.y).toBeCloseTo(287.84);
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
      expect(parked.y + 144).toBeLessThan(583);
      expect(parked.x + 104).toBeLessThan(390);
    } finally {
      vi.unstubAllGlobals();
    }
  });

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

      run({ ...payload, phase: "resolve" });

      expect(onResolveComplete).toHaveBeenCalled();
      expect(actorStore.current.has(getDevCardPlayActorKey(payload))).toBe(false);
    } finally {
      if (previousDocument === undefined) {
        delete global.document;
      } else {
        global.document = previousDocument;
      }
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
      expect(onPayoutComplete).not.toHaveBeenCalled();
      secondCardLands();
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
    ["local", ["Wood", "Ore"]],
    ["local", ["Wood", "Wood"]],
    ["opponent", ["Wood", "Ore"]],
  ])("starts a %s Plenty payout at its visible source and lands each card in its hand", (perspective, resources) => {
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
        getSourceEl: (_, id) => id === "p0-devcards" ? makeElement(shell)
          : makeElement({ left: hand[id.slice(3)], top: 500, width: 44, height: 44 }),
      });
      run({ payload: { phase: "resolve", cardType: "yearOfPlenty", playerId: "0", resources }, plentyOrigins: origins });
      resources.forEach((resource, index) => {
        const [card, start] = gsap.set.mock.calls[index + 1];
        expect(card).toBe(layer.children[index + 1]);
        const rect = perspective === "local" ? origins.get(resource) : shell;
        expect(start.x).toBe(rect.left + rect.width / 2 - 22);
        expect(start.y).toBe(rect.top + rect.height / 2 - 31);
        const travel = gsap.timeline.mock.results[index].value.to.mock.calls
          .map(([, tween]) => tween).find(tween => tween.ease === "power2.inOut");
        if (perspective === "local") {
          hand[resource] += 28;
          travel.onUpdate.call({ ratio: 1 });
          expect(card.style.x).toBe(hand[resource]);
          expect(card.style.y).toBe(491);
        } else {
          expect(travel.x).toBe(hand[resource]);
          expect(travel.y).toBe(491);
        }
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
