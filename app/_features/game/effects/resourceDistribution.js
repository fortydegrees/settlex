import { gsap } from "gsap";
import { tilePixelVector } from "../board/coordinates";
import { isDocumentHidden } from "../../../../lib/client/visibility";
import { createArrivalCounter, createResourceFlight, followResourceTarget, resourceAnchor } from "./resourceFlight";

const TOKEN_CLASS = "pointer-events-none drop-shadow-[0_2px_2px_rgba(15,23,42,0.42)]";
const RESOURCE_CARD_SIZE_MULTIPLIER = 0.9;

const POP_SCALES = {
  from: 0.2,
  overshoot: 1.15,
  settle: 1
};

const POP_DURATIONS = {
  pop: 0.18,
  settle: 0.6
};

const BASE_DELAY = 1;
const POP_STAGGER = 0.1;
const TRAVEL_STAGGER = 0.02;
const TRAVEL_CUE_LEAD = 0.15;

const TRAVEL_DURATION = 0.6;
const ROTATE_DEG = 3;
const LANDING_FADE = { duration: 0.12, ease: "power1.in" };

export function scheduleResourceCues(timeline, emitCue, producingTileIds) {
  if (!timeline || !emitCue) return;
  timeline.call(() => emitCue("resource:pop:start", { producingTileIds }), null, "pop");
}

export function getDistributionTimings({
  index,
  count,
  baseDelay,
  popStagger,
  travelStagger,
  popDuration,
  travelCueLead = 0
}) {
  const travelStart = baseDelay + popStagger * (count - 1) + popDuration;
  return {
    popStart: baseDelay + popStagger * index,
    travelStart,
    travelStartForCard: travelStart + travelStagger * index,
    travelCueAt: Math.max(0, travelStart - travelCueLead)
  };
}

export function getCardAnimationConfig({
  startX,
  startY,
  endX,
  endY,
  jitterX = 0,
  jitterY = 0,
  rotate = 0,
  scaleMultiplier = 1,
  endScale = 1,
  reducedMotion = false
}) {
  const from = {
    x: startX + jitterX,
    y: startY + jitterY,
    opacity: 0,
    scale: (reducedMotion ? 1 : POP_SCALES.from) * scaleMultiplier,
    rotation: rotate
  };
  if (reducedMotion) {
    return {
      from,
      pop: { opacity: 1, duration: POP_DURATIONS.pop },
      settle: { duration: POP_DURATIONS.settle },
      travel: { opacity: 0, duration: TRAVEL_DURATION }
    };
  }

  return {
    from,
    pop: {
      opacity: 1,
      scale: POP_SCALES.overshoot * scaleMultiplier,
      duration: POP_DURATIONS.pop,
      ease: "back.out(2)"
    },
    settle: {
      scale: POP_SCALES.settle * scaleMultiplier,
      duration: POP_DURATIONS.settle,
      ease: "power2.out"
    },
    travel: {
      x: endX,
      y: endY,
      scale: endScale,
      rotation: 0,
      duration: TRAVEL_DURATION,
      ease: "power1.inOut"
    }
  };
}

export function getRandomizedOffsets(random = Math.random, cardWidth = 30) {
  return {
    jitterX: (random() * 2 - 1) * cardWidth * 0.12,
    jitterY: (random() * 2 - 1) * cardWidth * 0.08,
    rotate: (random() * 2 - 1) * ROTATE_DEG
  };
}

export function getPayoutOffsets(cards, cardWidth, random) {
  const byTile = new Map();
  cards.forEach((card, index) => {
    const key = card.tileId ?? card.coordinate.join(",");
    if (!byTile.has(key)) byTile.set(key, []);
    byTile.get(key).push(index);
  });

  const offsets = [];
  for (const indices of byTile.values()) {
    if (indices.length === 1) {
      offsets[indices[0]] = getRandomizedOffsets(random, cardWidth);
      continue;
    }
    // Keep even a full hex of cities within the width of the producing tile.
    const span = cardWidth * Math.min(2.1, 1.05 * (indices.length - 1));
    indices.forEach((index, slot) => {
      const position = slot / (indices.length - 1) - 0.5;
      offsets[index] = { jitterX: position * span, jitterY: 0, rotate: position * 12 };
    });
  }
  return offsets;
}

export function getBoardViewportScale({
  boardRect,
  layoutContainerWidth
} = {}) {
  if (!boardRect) return 1;
  const boardWidth = Number(boardRect.width);
  const containerWidth = Number(layoutContainerWidth);
  if (!Number.isFinite(boardWidth) || boardWidth <= 0) return 1;
  if (!Number.isFinite(containerWidth) || containerWidth <= 0) return 1;
  return boardWidth / containerWidth;
}

export function getTileCardStartPosition({
  boardRect,
  tileX,
  tileY,
  size,
  cardWidth,
  cardHeight,
  scale = 1
}) {
  return {
    startX: boardRect.left + tileX * scale - cardWidth / 2,
    startY: boardRect.top + (tileY - size / 2) * scale - cardHeight / 2
  };
}

export function getCardTravelTargetPosition({
  targetRect,
  cardWidth,
  cardHeight
} = {}) {
  if (!targetRect) {
    return {
      endX: 0,
      endY: 0
    };
  }

  return {
    endX: targetRect.left + (targetRect.width - cardWidth) / 2,
    endY: targetRect.top + (targetRect.height - cardHeight) / 2
  };
}

export function createResourceDistributionRunner({
  layerEl,
  getLayerEl,
  getTileEl,
  getLayout,
  getBoardRect,
  emitCue,
  onComplete,
  playWhileHidden = false,
  random = Math.random,
  resourceDisplay,
  themeId
} = {}) {
  return function run(payload, onRunComplete = onComplete) {
    let completed = false;
    const notifyComplete = () => {
      if (completed) return;
      completed = true;
      onRunComplete?.();
    };

    if (typeof document === "undefined") {
      notifyComplete();
      return;
    }
    if (isDocumentHidden() && !playWhileHidden) {
      notifyComplete();
      return;
    }

    const resolvedLayer = getLayerEl ? getLayerEl() : layerEl;
    if (!resolvedLayer || !getLayout || !getBoardRect) {
      notifyComplete();
      return;
    }

    const cards = Array.isArray(payload) ? payload : payload?.cards ?? [];
    if (!cards.length) {
      notifyComplete();
      return;
    }

    const popDuration = POP_DURATIONS.pop + POP_DURATIONS.settle;
    const layout = getLayout();
    if (!layout?.size || !layout?.center) {
      notifyComplete();
      return;
    }
    const { size, center } = layout;
    const boardRect = getBoardRect();
    if (!boardRect) {
      notifyComplete();
      return;
    }
    const scale = getBoardViewportScale({
      boardRect,
      layoutContainerWidth: layout.containerWidth
    });

    const cardWidth = size * 0.5 * RESOURCE_CARD_SIZE_MULTIPLIER;
    const cardHeight = size * 0.7 * RESOURCE_CARD_SIZE_MULTIPLIER;
    const offsets = getPayoutOffsets(cards, cardWidth * scale, random);
    const producingTileIds = [...new Set(cards.map(card => card.tileId).filter(id => id != null))];
    const waitingTiles = new Set(producingTileIds);
    const reducedMotion = typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    let activeAnimations = 0;
    const firstCards = [];

    const nextArrival = createArrivalCounter();
    cards.forEach((card, index) => {
      const [centerX, centerY] = center;
      const [tileX, tileY] = tilePixelVector(card.coordinate, size, centerX, centerY);

      const { startX, startY } = getTileCardStartPosition({
        boardRect,
        tileX,
        tileY,
        size,
        cardWidth,
        cardHeight,
        scale
      });

      const arrival = nextArrival(card.playerID, card.resource);
      const anchor = () => resourceAnchor(card.playerID, card.resource, undefined, arrival);
      const firstCardSlot = () => {
        const target = anchor();
        return target?.dataset?.firstArrival ? target : null;
      };
      const destination = () => {
        const targetRect = anchor()?.getBoundingClientRect();
        if (!targetRect) return null;
        const { endX, endY } = getCardTravelTargetPosition({ targetRect, cardWidth, cardHeight });
        return { x: endX, y: endY };
      };
      const end = destination();
      if (!end) return;
      const specificTargetEl = document.getElementById(`p${card.playerID}-${card.resource}`);
      const el = createResourceFlight({
        layer: resolvedLayer, resource: card.resource, themeId, resourceDisplay, className: TOKEN_CLASS,
        size: { width: cardWidth, height: cardHeight },
      });
      resolvedLayer.appendChild(el);
      activeAnimations += 1;

      const anim = getCardAnimationConfig({
        startX,
        startY,
        endX: end.x,
        endY: end.y,
        ...offsets[index],
        reducedMotion,
        scaleMultiplier: scale,
        endScale: specificTargetEl ? 0.72 : 0.9
      });
      if (!reducedMotion && specificTargetEl) {
        const endScale = anim.travel.scale;
        anim.travel.scale = () => {
          const width = firstCardSlot()?.getBoundingClientRect().width;
          return width ? width / cardWidth : endScale;
        };
        anim.travel.onUpdate = followResourceTarget(el, anim.from, destination, end);
      }
      const timings = getDistributionTimings({
        index,
        count: cards.length,
        baseDelay: BASE_DELAY,
        popStagger: POP_STAGGER,
        travelStagger: TRAVEL_STAGGER,
        popDuration,
        travelCueLead: TRAVEL_CUE_LEAD
      });

      gsap.set(el, anim.from);

      // One handoff per hex, even when a city or several players collect.
      // Do not hide the printed symbol until this tile's first pop.
      let tile = waitingTiles.delete(card.tileId) ? getTileEl?.(card.tileId) : null;
      const restoreTile = () => {
        tile?.removeAttribute("data-tile-payout");
        tile = null;
      };
      const finish = (interrupted = false) => {
        restoreTile();
        if (!interrupted && !reducedMotion && firstCardSlot()) firstCards.push(el);
        else el.remove();
        activeAnimations -= 1;
        if (activeAnimations) return;
        // The hand cannot reveal its first cards until the entire payout
        // lands. Keep them over their slots while the outline fades away.
        notifyComplete();
        if (!firstCards.length) return;
        const clear = () => firstCards.forEach(face => face.remove());
        if (interrupted || isDocumentHidden()) clear();
        else gsap.to(firstCards, { ...LANDING_FADE, opacity: 0, onComplete: clear, onInterrupt: clear });
      };
      const tl = gsap.timeline({ onInterrupt: () => finish(true), onComplete: finish });

      tl.addLabel("pop", timings.popStart)
        .to(el, anim.pop, "pop")
        .to(el, anim.settle)
        .addLabel("travel", timings.travelStartForCard)
        .to(el, anim.travel, "travel");

      if (!reducedMotion) {
        tl.to(el, { ...LANDING_FADE, opacity: () => firstCardSlot() ? 1 : 0 }, `>-${LANDING_FADE.duration}`);
      }

      if (tile) {
        tl.call(() => tile?.setAttribute("data-tile-payout", ""), null, "pop");
        tl.call(restoreTile, null, reducedMotion ? "travel+=0.4" : "travel+=0.1");
      }

      const firstCard = activeAnimations === 1;
      scheduleResourceCues(tl, emitCue, firstCard ? producingTileIds : undefined);
      if (emitCue && firstCard) {
        tl.call(() => emitCue("resource:travel:start"), null, timings.travelCueAt);
      }
    });

    if (activeAnimations === 0) {
      notifyComplete();
    }
  };
}
