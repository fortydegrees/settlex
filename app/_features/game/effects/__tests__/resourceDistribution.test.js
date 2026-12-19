import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { gsap } from "gsap";

vi.mock("gsap", () => {
  const makeTimeline = () => {
    const timeline = {
      addLabel: vi.fn(() => timeline),
      call: vi.fn(() => timeline),
      to: vi.fn(() => timeline)
    };
    return timeline;
  };

  return {
    gsap: {
      quickSetter: (el, prop) => value => { el.style[prop] = value; },
      set: vi.fn(),
      timeline: vi.fn(makeTimeline)
    }
  };
});

import {
  getBoardViewportScale,
  getCardTravelTargetPosition,
  getCardAnimationConfig,
  createResourceDistributionRunner,
  getDistributionTimings,
  getPayoutOffsets,
  getTileCardStartPosition,
  getRandomizedOffsets,
  scheduleResourceCues
} from "../resourceDistribution";

const resourceCardAssetDir = fileURLToPath(
  new URL("../../../../../public/svgs/cards/resource/", import.meta.url)
);

function popLastPair() {
  for (const { value: timeline } of gsap.timeline.mock.results.slice(-2)) {
    for (const [callback, , at] of timeline.call.mock.calls) {
      if (at === "pop") callback();
    }
  }
}

describe("resourceDistribution cues", () => {
  it("registers pop-start cue", () => {
    const calls = [];
    const tl = {
      call: (_, __, label) => calls.push(label)
    };
    scheduleResourceCues(tl, () => {});
    expect(calls).toContain("pop");
  });

  it("builds a pop-heavy card animation config", () => {
    const config = getCardAnimationConfig({
      startX: 10,
      startY: 20,
      endX: 100,
      endY: 200,
      jitterX: 2,
      jitterY: -3,
      rotate: 4
    });

    expect(config.from.scale).toBeLessThan(1);
    expect(config.pop.scale).toBeGreaterThan(1);
    expect(config.settle.scale).toBe(1);
    expect(config.pop.ease).toContain("back");
    expect(config.from.x).toBe(12);
    expect(config.from.y).toBe(17);
    expect(config.travel.x).toBe(100);
    expect(config.travel.y).toBe(200);
  });

  it("supports board-space scaling and normalizes to HUD scale during travel", () => {
    const config = getCardAnimationConfig({
      startX: 10,
      startY: 20,
      endX: 100,
      endY: 200,
      scaleMultiplier: 2,
      endScale: 1
    });

    expect(config.from.scale).toBeCloseTo(0.4, 5);
    expect(config.pop.scale).toBeCloseTo(2.3, 5);
    expect(config.settle.scale).toBe(2);
    expect(config.travel.scale).toBe(1);
  });

  it("computes jitter offsets from provided random", () => {
    const rand = () => 1;
    const offsets = getRandomizedOffsets(rand);
    expect(offsets.jitterX).toBeGreaterThan(0);
    expect(offsets.jitterY).toBeGreaterThan(0);
    expect(offsets.rotate).toBeGreaterThan(0);
    expect(getRandomizedOffsets(rand, 15).jitterY).toBeCloseTo(offsets.jitterY / 2);
  });

  it("fans cards from each hex together, including interleaved payouts", () => {
    const cards = [{ tileId: 0 }, { tileId: 1 }, { tileId: 0 }];
    const [left, single, right] = getPayoutOffsets(cards, 30, () => 0.5);
    expect(single.jitterX).toBe(0);
    expect(right.jitterX - left.jitterX).toBeGreaterThanOrEqual(30);
    expect(left.jitterX).toBe(-right.jitterX);
    expect(left.rotate).toBeLessThan(0);
    expect(right.rotate).toBe(-left.rotate);
    expect(getPayoutOffsets(cards, 15)[0].jitterX).toBeCloseTo(left.jitterX / 2);

    const crowded = getPayoutOffsets(Array(6).fill(cards[0]), 30);
    expect(new Set(crowded.map(card => card.jitterX)).size).toBe(6);
    expect(crowded[5].jitterX - crowded[0].jitterX).toBeLessThan(75);
  });

  it("keeps the cards still and preserves the cue timings with reduced motion", () => {
    const positions = { startX: 5, startY: 6, endX: 200, endY: 300 };
    const normal = getCardAnimationConfig(positions);
    const reduced = getCardAnimationConfig({ ...positions, reducedMotion: true });
    expect(reduced.from).toMatchObject({ x: 5, y: 6, opacity: 0, scale: 1 });
    expect(reduced.pop.opacity).toBe(1);
    expect(reduced.travel.opacity).toBe(0);
    for (const phase of ["pop", "settle", "travel"]) {
      expect(reduced[phase].duration).toBe(normal[phase].duration);
      for (const prop of ["x", "y", "scale", "rotation"]) {
        expect(reduced[phase][prop]).toBeUndefined();
      }
    }
  });

  it("schedules travel after the final pop settles", () => {
    const timings = getDistributionTimings({
      index: 2,
      count: 4,
      baseDelay: 1,
      popStagger: 0.1,
      travelStagger: 0.02,
      popDuration: 0.3,
      travelCueLead: 0.02
    });

    expect(timings.travelStart).toBeCloseTo(1 + 0.1 * (4 - 1) + 0.3, 5);
    expect(timings.travelStartForCard).toBeCloseTo(
      timings.travelStart + 0.02 * 2,
      5
    );
  });

  it("offsets travel cue by the lead time", () => {
    const timings = getDistributionTimings({
      index: 0,
      count: 1,
      baseDelay: 1,
      popStagger: 0.1,
      travelStagger: 0.02,
      popDuration: 0.3,
      travelCueLead: 0.02
    });

    expect(timings.travelCueAt).toBeCloseTo(timings.travelStart - 0.02, 5);
  });

  it("converts tile start position into viewport space with zoom scale", () => {
    const boardRect = { left: 10, top: 20, width: 2000 };
    const layoutContainerWidth = 1000;
    const scale = getBoardViewportScale({
      boardRect,
      layoutContainerWidth
    });
    const { startX, startY } = getTileCardStartPosition({
      boardRect,
      tileX: 300,
      tileY: 400,
      size: 100,
      cardWidth: 50,
      cardHeight: 70,
      scale
    });

    expect(scale).toBe(2);
    expect(startX).toBe(585);
    expect(startY + 35).toBe(720);
  });

  it("centers the card on the resource icon", () => {
    expect(
      getCardTravelTargetPosition({
        targetRect: { left: 120, top: 200, width: 40, height: 40 },
        cardWidth: 45,
        cardHeight: 63
      })
    ).toEqual({
      endX: 117.5,
      endY: 188.5
    });
  });

  it("centers vertically when targeting a generic resource stack", () => {
    expect(
      getCardTravelTargetPosition({
        targetRect: { left: 120, top: 200, width: 45, height: 72 },
        cardWidth: 45,
        cardHeight: 63
      })
    ).toEqual({
      endX: 120,
      endY: 204.5
    });
  });

  it.each([
    ["cards", "/svgs/cards/resource/card_wood.svg"],
    ["icons", "/svgs/palette-themes/emoji/icon_wood.svg"],
  ])("sends matching %s to the face inside the hand control", (resourceDisplay, src) => {
    const makeElement = (tagName) => ({
      tagName: tagName.toUpperCase(),
      className: "",
      style: {},
      dataset: {},
      children: [],
      appendChild(child) {
        this.children.push(child);
        return child;
      },
      remove() {}
    });
    const layerEl = makeElement("div");
    const icon = {
      getBoundingClientRect: () => ({ left: 320, top: 180, width: 40, height: 40 })
    };
    const targetEl = {
      querySelector: selector => selector === "img" ? icon : null,
      getBoundingClientRect: () => ({ left: 280, top: 180, width: 80, height: 40 })
    };
    const fakeDocument = {
      hidden: false,
      createElement(tagName) {
        return makeElement(tagName);
      },
      getElementById(id) {
        return id === "p0-Wood" ? targetEl : null;
      }
    };
    const previousDocument = global.document;

    global.document = fakeDocument;

    try {
      const run = createResourceDistributionRunner({
        layerEl,
        getLayout: () => ({
          size: 100,
          center: [0, 0],
          containerWidth: 1000
        }),
        getBoardRect: () => ({
          left: 10,
          top: 20,
          width: 1000
        }),
        random: () => 0.5,
        themeId: "emoji",
        resourceDisplay,
      });

      run([
        {
          coordinate: [0, 0, 0],
          playerID: 0,
          resource: "Wood"
        }
      ]);

      expect(layerEl.children).toHaveLength(1);
      expect(layerEl.children[0].style.backgroundColor ?? "").toBe("");
      expect(layerEl.children[0].style.width).toBe("45px");
      expect(layerEl.children[0].style.height).toBe("63px");
      expect(layerEl.children[0].children).toHaveLength(1);
      expect(layerEl.children[0].children[0].tagName).toBe("IMG");
      expect(layerEl.children[0].children[0].src).toBe(src);
      expect(layerEl.children[0].children[0].draggable).toBe(false);
      expect(layerEl.children[0].children[0].style.objectFit).toBe("contain");
      const timeline = gsap.timeline.mock.results.at(-1).value;
      expect(timeline.to).toHaveBeenCalledWith(
        layerEl.children[0],
        expect.objectContaining({ x: 317.5, y: 168.5 }),
        "travel"
      );
    } finally {
      if (previousDocument === undefined) {
        delete global.document;
      } else {
        global.document = previousDocument;
      }
    }
  });

  it("retargets an icon payout to two card slots after a mode change and releases an interrupted payout", () => {
    let left = 200;
    const targets = [0, 40].map(offset => ({
      getBoundingClientRect: () => ({ left: left + offset, top: 300, width: 30, height: 42 }),
    }));
    let slot = targets[0];
    const cards = {
      querySelector: selector => targets.find((_, i) => selector === `[data-resource-arrival="${i}"]`),
    };
    const layerEl = { appendChild: vi.fn() };
    const tile = { setAttribute: vi.fn(), removeAttribute: vi.fn() };
    const complete = vi.fn();
    vi.stubGlobal("document", {
      hidden: false,
      createElement: () => ({ style: {}, dataset: {}, appendChild() {}, remove() {} }),
      getElementById: id => id === "p0-Wheat" ? slot : null,
    });
    try {
      const run = createResourceDistributionRunner({
        layerEl,
        getTileEl: () => tile,
        getLayout: () => ({ size: 100, center: [0, 0], containerWidth: 1000 }),
        getBoardRect: () => ({ left: 0, top: 0, width: 1000 }),
      });
      const wheat = { tileId: 0, coordinate: [0, 0, 0], playerID: 0, resource: "Wheat" };
      run([wheat, wheat], complete);
      expect(tile.setAttribute).not.toHaveBeenCalled();
      popLastPair();
      expect(tile.setAttribute).toHaveBeenCalledOnce();
      slot = cards;
      left += 75;
      const positions = gsap.timeline.mock.results.slice(-2).map(({ value: timeline }) => {
        const [card, travel] = timeline.to.mock.calls.find(([, , label]) => label === "travel");
        travel.onUpdate.call({ ratio: 1 });
        return [card.style.x, card.style.y];
      });
      expect(positions).toEqual([[267.5, 289.5], [307.5, 289.5]]);
      gsap.timeline.mock.calls.at(-1)[0].onComplete();
      expect(complete).not.toHaveBeenCalled();
      expect(tile.removeAttribute).not.toHaveBeenCalled();
      gsap.timeline.mock.calls.at(-2)[0].onInterrupt();
      expect(tile.removeAttribute).toHaveBeenCalledWith("data-tile-payout");
      expect(complete).toHaveBeenCalledOnce();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("keeps resource-card SVG references self-contained for browser rendering", () => {
    const assetFiles = fs
      .readdirSync(resourceCardAssetDir)
      .filter((fileName) => fileName.endsWith(".svg"));

    expect(assetFiles).toContain("card_wood.svg");

    for (const fileName of assetFiles) {
      const source = fs.readFileSync(path.join(resourceCardAssetDir, fileName), "utf8");
      const definedIds = new Set(
        [...source.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1])
      );
      const referencedIds = [
        ...source.matchAll(/url\(#([^)]+)\)/g)
      ].map((match) => match[1]);

      expect(
        referencedIds.filter((id) => !definedIds.has(id)),
        `${fileName} references undefined SVG ids`
      ).toEqual([]);
    }
  });

  it("invokes onComplete after the local distribution run finishes", () => {
    const makeElement = (tagName) => ({
      tagName: tagName.toUpperCase(),
      className: "",
      style: {},
      dataset: {},
      children: [],
      appendChild(child) {
        this.children.push(child);
        return child;
      },
      remove() {}
    });
    const layerEl = makeElement("div");
    const targetEl = {
      getBoundingClientRect: () => ({ left: 320, top: 180, width: 40, height: 40 })
    };
    const fakeDocument = {
      hidden: false,
      createElement(tagName) {
        return makeElement(tagName);
      },
      getElementById(id) {
        return id === "p0-resources" ? targetEl : null;
      }
    };
    const onComplete = vi.fn();
    const emitCue = vi.fn();
    const previousDocument = global.document;

    global.document = fakeDocument;

    try {
      const run = createResourceDistributionRunner({
        layerEl,
        getLayout: () => ({
          size: 100,
          center: [0, 0],
          containerWidth: 1000
        }),
        getBoardRect: () => ({
          left: 10,
          top: 20,
          width: 1000
        }),
        random: () => 0.5,
        themeId: "classic",
        emitCue,
        onComplete
      });

      const card = { tileId: 0, coordinate: [0, 0, 0], playerID: 0, resource: "Wood" };
      const onThisRollComplete = vi.fn();
      run([card, card], onThisRollComplete);
      popLastPair();
      const pops = emitCue.mock.calls.filter(([name]) => name === "resource:pop:start");
      expect(pops.map(([, detail]) => detail?.producingTileIds)).toEqual([[0], undefined]);

      const [first, last] = gsap.timeline.mock.calls.slice(-2).map(([options]) => options);
      expect(onThisRollComplete).not.toHaveBeenCalled();
      first.onComplete();
      expect(onThisRollComplete).not.toHaveBeenCalled();
      last.onComplete();
      expect(onThisRollComplete).toHaveBeenCalledOnce();
      expect(onComplete).not.toHaveBeenCalled();
    } finally {
      if (previousDocument === undefined) {
        delete global.document;
      } else {
        global.document = previousDocument;
      }
    }
  });
});
