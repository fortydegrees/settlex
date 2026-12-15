import { gsap } from "gsap";
import { tilePixelVector } from "../board/coordinates";
import { isDocumentHidden } from "../../../../lib/client/visibility";
import {
  getClassicSvgPath,
  getThemedSvgPath,
  handleThemeImageError,
} from "../../theme/themes";

const TOKEN_CLASS = "pointer-events-none drop-shadow-[0_2px_2px_rgba(15,23,42,0.42)]";
const RESOURCE_CARD_BACK_FILE = "cards/resource/card_rescardback.svg";
const RESOURCE_CARD_SIZE_MULTIPLIER = 0.9;
const RESOURCE_CARD_FILES_BY_RESOURCE = Object.freeze({
  Wood: "cards/resource/card_wood.svg",
  Brick: "cards/resource/card_brick.svg",
  Sheep: "cards/resource/card_sheep.svg",
  Wheat: "cards/resource/card_wheat.svg",
  Ore: "cards/resource/card_ore.svg",
});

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
const LANDING_FADE = 0.12;

function createCardElement(resource, themeId) {
  const el = document.createElement("div");
  el.className = TOKEN_CLASS;
  el.style.position = "absolute";
  el.style.pointerEvents = "none";

  const img = document.createElement("img");
  const fileName = RESOURCE_CARD_FILES_BY_RESOURCE[resource] ?? RESOURCE_CARD_BACK_FILE;
  img.src = getThemedSvgPath(themeId, fileName);
  img.alt = "";
  img.draggable = false;
  img.style.display = "block";
  img.style.width = "100%";
  img.style.height = "100%";
  img.style.objectFit = "contain";
  img.onerror = (event) =>
    handleThemeImageError(event, getClassicSvgPath(RESOURCE_CARD_BACK_FILE));
  el.appendChild(img);
  return el;
}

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
    const span = cardWidth * Math.min(2.1, 0.8 * (indices.length - 1));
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
  getLayout,
  getBoardRect,
  emitCue,
  onComplete,
  playWhileHidden = false,
  random = Math.random,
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
    const reducedMotion = typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    let activeAnimations = 0;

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

      const specificId = `p${card.playerID}-${card.resource}`;
      const genericId = `p${card.playerID}-resources`;
      const specificTargetEl = document.getElementById(specificId);
      const targetEl = specificTargetEl?.querySelector("img") ??
        specificTargetEl ?? document.getElementById(genericId);
      if (!targetEl) return;

      const targetRect = targetEl.getBoundingClientRect();
      const { endX, endY } = getCardTravelTargetPosition({
        targetRect,
        cardWidth,
        cardHeight
      });

      const el = createCardElement(card.resource, themeId);
      el.style.width = `${cardWidth}px`;
      el.style.height = `${cardHeight}px`;
      resolvedLayer.appendChild(el);
      activeAnimations += 1;

      const anim = getCardAnimationConfig({
        startX,
        startY,
        endX,
        endY,
        ...offsets[index],
        reducedMotion,
        scaleMultiplier: scale,
        endScale: specificTargetEl ? 0.72 : 0.9
      });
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

      const tl = gsap.timeline({
        onInterrupt: () => el.remove(),
        onComplete: () => {
          el.remove();
          activeAnimations -= 1;
          if (activeAnimations === 0) notifyComplete();
        }
      });

      tl.addLabel("pop", timings.popStart)
        .to(el, anim.pop, "pop")
        .to(el, anim.settle)
        .addLabel("travel", timings.travelStartForCard)
        .to(el, anim.travel, "travel");

      if (!reducedMotion) {
        tl.to(el, { opacity: 0, duration: LANDING_FADE, ease: "power1.in" }, `>-${LANDING_FADE}`);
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
