import { gsap } from "gsap";
import { isDocumentHidden } from "../../../../lib/client/visibility";
import { isChoiceDevCardType } from "../../../../lib/game-runtime/moves/devCardFlow";
import { removeDevCardPlayActor } from "./devCardPlayPresentation";
import {
  getClassicSvgPath,
  getThemedSvgPath,
  handleThemeImageError
} from "../../theme/themes";

const DEV_CARD_FACE_SVGS = Object.freeze({
  knight: "/svgs/cards/development/knight.svg",
  roadBuilding: "/svgs/cards/development/roadbuilding.svg",
  yearOfPlenty: "/svgs/cards/development/year_of_plenty.svg",
  monopoly: "/svgs/cards/development/monopoly.svg"
});
const DEV_CARD_BACK_SRC = "/svgs/cards/development/card_devcardback.svg";
const RESOURCE_CARD_BACK_FILE = "cards/resource/card_rescardback.svg";
const RESOURCE_CARD_FILES_BY_RESOURCE = Object.freeze({
  Wood: "cards/resource/card_wood.svg",
  Brick: "cards/resource/card_brick.svg",
  Sheep: "cards/resource/card_sheep.svg",
  Wheat: "cards/resource/card_wheat.svg",
  Ore: "cards/resource/card_ore.svg"
});
const CARD_WIDTH = 52;
const CARD_HEIGHT = 72;
// Render the temporary actor at its settled size. Safari/WebKit can otherwise
// rasterize the filtered SVG at 52x72 and enlarge that backing layer at scale 2.
const PLAYED_CARD_RENDER_MULTIPLIER = 2;
const PLAYED_CARD_WIDTH = CARD_WIDTH * PLAYED_CARD_RENDER_MULTIPLIER;
const PLAYED_CARD_HEIGHT = CARD_HEIGHT * PLAYED_CARD_RENDER_MULTIPLIER;
const PLAYED_CARD_ORIGIN_OFFSET = Object.freeze({
  x: (PLAYED_CARD_WIDTH - CARD_WIDTH) / 2,
  y: (PLAYED_CARD_HEIGHT - CARD_HEIGHT) / 2
});
const RESOURCE_CARD_WIDTH = 44;
const RESOURCE_CARD_HEIGHT = 62;
const CARD_CLASS = "pointer-events-none drop-shadow-xl";
const RESOURCE_CARD_CLASS = "pointer-events-none drop-shadow-lg";
const PLAYED_SCALE_BY_PERSPECTIVE = Object.freeze({
  local: 1,
  opponent: 1,
  spectator: 1
});
// These values are doubled because the actor scale is halved, preserving the
// existing visible shadow throughout the animation.
const FLOAT_SHADOW =
  "drop-shadow(0 44px 56px rgba(15, 23, 42, 0.42)) drop-shadow(0 16px 20px rgba(15, 23, 42, 0.32))";
const LOCAL_PLAYED_OFFSET = Object.freeze({ x: 0, y: -28 });
const CHOICE_DRAWER_GAP = 8;
const OPPONENT_REVEAL_PAUSE = 0.3;
const OPPONENT_FLIP_DURATION = 0.42;
const START_POP_DURATION = 0.32;
const START_SETTLE_DURATION = 0.18;
// Your own card is face up from the start; its sound lands once the card has
// mostly popped out of your hand. An opponent's sounds when its face turns up.
export const LOCAL_FACE_CUE_AT = 0.2;
const RESOURCE_FLOW_DELAY = 0.18;
const RESOURCE_FLOW_FADE_DURATION = 0.08;
const YOP_RESOURCE_HOLD_DURATION = 0.62;
const RESOURCE_FLOW_DEFAULT_CONFIG = Object.freeze({
  stagger: 0.06,
  popFromScale: 0.72,
  popScale: 1,
  travelScale: 0.76,
  popDuration: 0.1,
  holdDuration: 0,
  travelDuration: 0.44,
  hoverSpreadX: 0,
  hoverOffsetY: 0,
  simultaneousTravel: false
});
const RESOURCE_FLOW_CONFIG_BY_CARD = Object.freeze({
  // Cards leaving a hand share one spacing (see DISCARD_STAGGER).
  monopoly: { ...RESOURCE_FLOW_DEFAULT_CONFIG, stagger: 0.08 },
  yearOfPlenty: {
    stagger: 0.4,
    popFromScale: 0.2,
    popScale: 1.16,
    travelScale: 0.9,
    popDuration: 0.18,
    holdDuration: YOP_RESOURCE_HOLD_DURATION,
    travelDuration: 0.5,
    hoverSpreadX: 52,
    hoverOffsetY: -8,
    simultaneousTravel: true
  }
});
// A local pick travels only from the open drawer to the hand just below it.
const PICKER_PAYOUT = {
  ...RESOURCE_FLOW_DEFAULT_CONFIG, stagger: 0.1, popFromScale: 0.3,
  popScale: 0.88, popDuration: 0.14, holdDuration: 0.06,
  hoverOffsetY: -8, travelDuration: 0.32,
};
const MONOPOLY_SELECTION_PREVIEW_CONFIG = Object.freeze({
  popFromScale: 0.2,
  popScale: 1.16,
  popDuration: 0.18,
  holdDuration: YOP_RESOURCE_HOLD_DURATION,
  lingerDuration: 1,
  hoverOffsetY: -8
});

const getCenterPosition = (rect, width = CARD_WIDTH, height = CARD_HEIGHT) => ({
  x: rect.left + rect.width / 2 - width / 2,
  y: rect.top + rect.height / 2 - height / 2
});

const getPlayedActorPosition = (
  rect,
  visualWidth = CARD_WIDTH,
  visualHeight = CARD_HEIGHT
) => {
  const position = getCenterPosition(rect, visualWidth, visualHeight);
  return {
    x: position.x - PLAYED_CARD_ORIGIN_OFFSET.x,
    y: position.y - PLAYED_CARD_ORIGIN_OFFSET.y
  };
};

const getDevCardFaceSrc = (cardType) =>
  DEV_CARD_FACE_SVGS[cardType] ?? DEV_CARD_BACK_SRC;

const createDevCardElement = (cardType) => {
  const el = document.createElement("div");
  el.className = CARD_CLASS;
  el.style.position = "absolute";
  el.style.pointerEvents = "none";
  el.style.width = `${PLAYED_CARD_WIDTH}px`;
  el.style.height = `${PLAYED_CARD_HEIGHT}px`;
  el.style.transformStyle = "preserve-3d";
  el.style.filter = FLOAT_SHADOW;

  const img = document.createElement("img");
  img.src = getDevCardFaceSrc(cardType);
  img.alt = "";
  img.draggable = false;
  img.style.display = "block";
  img.style.width = "100%";
  img.style.height = "100%";
  img.style.objectFit = "contain";
  el.appendChild(img);
  return el;
};

const createResourceCardElement = (resource, themeId) => {
  const el = document.createElement("div");
  el.className = RESOURCE_CARD_CLASS;
  el.style.position = "absolute";
  el.style.pointerEvents = "none";
  el.style.width = `${RESOURCE_CARD_WIDTH}px`;
  el.style.height = `${RESOURCE_CARD_HEIGHT}px`;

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
};

const getResourceEndpointEl = ({ playerId, resource, getSourceEl, payload }) => {
  const specificId = `p${playerId}-${resource}`;
  const genericId = `p${playerId}-resources`;
  return (
    getSourceEl?.(payload, specificId) ??
    document.getElementById(specificId) ??
    getSourceEl?.(payload, genericId) ??
    document.getElementById(genericId)
  );
};

const getActorCenter = (el) => {
  const rect = el?.getBoundingClientRect?.();
  return rect ? getCenterPosition(rect, RESOURCE_CARD_WIDTH, RESOURCE_CARD_HEIGHT) : null;
};

const getResourceFlowCards = (payload) => {
  if (payload.cardType === "yearOfPlenty") {
    return (payload.resources ?? []).map((resource) => ({
      resource,
      fromPlayerId: null,
      toPlayerId: payload.playerId
    }));
  }
  if (payload.cardType === "monopoly") {
    return (payload.transfers ?? []).flatMap((transfer) =>
      Array.from({ length: transfer.count }, () => ({
        resource: transfer.resource,
        fromPlayerId: transfer.fromPlayerId,
        toPlayerId: transfer.toPlayerId
      }))
    );
  }
  return [];
};

const getHoverPosition = ({ start, index, count, config }) => ({
  x: start.x + (index - (count - 1) / 2) * config.hoverSpreadX,
  y: start.y + config.hoverOffsetY
});

// Closing the picker can reflow the hand during the flight. Follow the live
// tile all the way to landing, including when both picks share a destination.
function followHandTile(el, from, destination, fallback) {
  const setX = gsap.quickSetter(el, "x", "px");
  const setY = gsap.quickSetter(el, "y", "px");
  return function updateFlight() {
    const to = destination() ?? fallback;
    setX(from.x + (to.x - from.x) * this.ratio);
    setY(from.y + (to.y - from.y) * this.ratio);
  };
}

const runSpentCardExit = ({ el, delay = 0, onComplete }) => {
  gsap
    .timeline({
      delay,
      onComplete
    })
    .to(el, {
      y: "-=26",
      scale: 0.32 / PLAYED_CARD_RENDER_MULTIPLIER,
      opacity: 0,
      duration: 0.38,
      ease: "power2.inOut"
    });
};

const runMonopolySelectionPreview = ({
  payload,
  actorEl,
  layer,
  themeId,
  emitCue
}) => {
  if (payload.cardType !== "monopoly" || !payload.resource) return 0;
  const start = getActorCenter(actorEl);
  if (!start) return 0;
  const hover = {
    x: start.x,
    y: start.y + MONOPOLY_SELECTION_PREVIEW_CONFIG.hoverOffsetY
  };

  const el = createResourceCardElement(payload.resource, themeId);
  layer.appendChild(el);
  gsap.set(el, {
    x: start.x,
    y: start.y,
    opacity: 0,
    scale: MONOPOLY_SELECTION_PREVIEW_CONFIG.popFromScale,
    rotation: -2
  });
  gsap
    .timeline({
      delay: RESOURCE_FLOW_DELAY,
      onComplete: () => el.remove()
    })
    .call(() => emitCue?.("resource:pop:start"))
    .to(el, {
      x: hover.x,
      y: hover.y,
      opacity: 1,
      scale: MONOPOLY_SELECTION_PREVIEW_CONFIG.popScale,
      duration: MONOPOLY_SELECTION_PREVIEW_CONFIG.popDuration,
      ease: "back.out(2)"
    })
    .to(el, {
      scale: 1,
      duration:
        MONOPOLY_SELECTION_PREVIEW_CONFIG.holdDuration +
        MONOPOLY_SELECTION_PREVIEW_CONFIG.lingerDuration,
      ease: "power2.out"
    })
    .to(el, {
      opacity: 0,
      duration: RESOURCE_FLOW_FADE_DURATION,
      ease: "power1.out"
    });

  return (
    RESOURCE_FLOW_DELAY +
    MONOPOLY_SELECTION_PREVIEW_CONFIG.popDuration +
    MONOPOLY_SELECTION_PREVIEW_CONFIG.holdDuration +
    RESOURCE_FLOW_FADE_DURATION
  );
};

const runDevCardResourceFlow = ({
  payload,
  actorEl,
  layer,
  getSourceEl,
  plentyOrigins,
  themeId,
  emitCue,
  delayOffset = 0,
  onResourcesComplete
}) => {
  const flowCards = getResourceFlowCards(payload);
  if (flowCards.length === 0) return 0;
  const neutralStart = getActorCenter(actorEl);
  const config = plentyOrigins?.size ? PICKER_PAYOUT
    : RESOURCE_FLOW_CONFIG_BY_CARD[payload.cardType] ?? RESOURCE_FLOW_DEFAULT_CONFIG;
  const delay = delayOffset + (plentyOrigins?.size ? 0 : RESOURCE_FLOW_DELAY);
  const finalPopStart = config.stagger * Math.max(0, flowCards.length - 1);
  let animatedCount = 0;
  let activeAnimations = 0;

  flowCards.forEach((card, index) => {
    const sourceEl = card.fromPlayerId
      ? getResourceEndpointEl({
          playerId: card.fromPlayerId,
          resource: card.resource,
          getSourceEl,
          payload
        })
      : null;
    const destination = () => getActorCenter(getResourceEndpointEl({
      playerId: card.toPlayerId,
      resource: card.resource,
      getSourceEl,
      payload
    }));
    const pickerRect = plentyOrigins?.get(card.resource);
    const start = pickerRect ? getCenterPosition(pickerRect, RESOURCE_CARD_WIDTH, RESOURCE_CARD_HEIGHT)
      : getActorCenter(sourceEl) ?? neutralStart;
    const end = destination();
    if (!start || !end) return;
    const hover = getHoverPosition({
      start,
      index,
      count: flowCards.length,
      config
    });
    const holdDuration = config.simultaneousTravel
      ? config.holdDuration + Math.max(0, finalPopStart - index * config.stagger)
      : config.holdDuration;

    const el = createResourceCardElement(card.resource, themeId);
    layer.appendChild(el);
    animatedCount += 1;
    activeAnimations += 1;
    gsap.set(el, {
      x: start.x,
      y: start.y,
      opacity: 0,
      scale: config.popFromScale,
      rotation: index % 2 === 0 ? -2 : 2
    });
    gsap
      .timeline({
        delay: delay + index * config.stagger,
        onComplete: () => {
          el.remove();
          activeAnimations -= 1;
          if (activeAnimations === 0) onResourcesComplete?.();
        }
      })
      // Monopoly cards leave someone's hand, so they take the leaving woosh;
      // Year of Plenty cards pop out of the bank.
      .call(() =>
        emitCue?.(
          payload.cardType === "monopoly"
            ? "resource:travel:out"
            : "resource:pop:start"
        )
      )
      .to(el, {
        x: hover.x,
        y: hover.y,
        opacity: 1,
        scale: config.popScale,
        duration: config.popDuration,
        ease: "back.out(2)"
      })
      .to(el, {
        scale: 1,
        duration: holdDuration,
        ease: "power2.out"
      })
      .call(() => {
        if (payload.cardType === "yearOfPlenty") {
          emitCue?.("resource:travel:start");
        }
      })
      .to(el, {
        ...(pickerRect ? { onUpdate: followHandTile(el, hover, destination, end) } : end),
        scale: config.travelScale,
        rotation: 0,
        duration: config.travelDuration,
        ease: "power2.inOut"
      })
      .to(el, {
        opacity: 0,
        duration: RESOURCE_FLOW_FADE_DURATION,
        ease: "power1.out"
      });
  });

  if (animatedCount === 0) return 0;
  return (
    delay +
    config.stagger * Math.max(0, animatedCount - 1) +
    config.popDuration +
    config.holdDuration +
    config.travelDuration +
    RESOURCE_FLOW_FADE_DURATION
  );
};

export const getDevCardPlayActorKey = (payload = {}) =>
  payload.effectId ?? `devcard:${payload.cardType}:${payload.playerId}`;

export const getDevCardPlaySourceId = ({ playerId }) => `p${playerId}-devcards`;

export const getDevCardPlayedScale = (perspective) =>
  PLAYED_SCALE_BY_PERSPECTIVE[perspective] ?? PLAYED_SCALE_BY_PERSPECTIVE.opponent;

export const getDevCardPlayParkPosition = ({
  sourceRect,
  perspective,
  parkRect = null,
  choiceDrawerTop,
  choiceViewportWidth,
}) => {
  const playedScale = getDevCardPlayedScale(perspective);
  const visualHeight = PLAYED_CARD_HEIGHT * playedScale;
  const horizontalRect = parkRect ?? sourceRect;
  const x =
    horizontalRect.left +
    horizontalRect.width / 2 -
    CARD_WIDTH / 2 +
    (perspective === "local" ? LOCAL_PLAYED_OFFSET.x : 0) -
    PLAYED_CARD_ORIGIN_OFFSET.x;
  const viewportEdgeX = choiceViewportWidth > 0
    ? choiceViewportWidth - PLAYED_CARD_WIDTH * playedScale - CHOICE_DRAWER_GAP
    : x;
  const localY = sourceRect.top - visualHeight * 0.78 + LOCAL_PLAYED_OFFSET.y - PLAYED_CARD_ORIGIN_OFFSET.y;
  const drawerClearanceY = choiceDrawerTop == null ? localY : choiceDrawerTop - visualHeight - CHOICE_DRAWER_GAP;
  return {
    x: Math.min(x, viewportEdgeX),
    y: perspective === "local"
      ? Math.min(localY, drawerClearanceY)
      : sourceRect.bottom + visualHeight * 0.36 - PLAYED_CARD_ORIGIN_OFFSET.y,
  };
};

export function createDevCardPlayRunner({
  layerEl,
  getLayerEl,
  getSourceEl,
  getTargetEl,
  getPerspective,
  getMotionPolicy,
  actorStore,
  afterPaint,
  playWhileHidden = false,
  emitCue,
  onStart,
  onResolveComplete,
  themeId
} = {}) {
  const getLayer = () => (getLayerEl ? getLayerEl() : layerEl);
  const store = actorStore ?? { current: new Map() };

  const cleanupActor = (key) => removeDevCardPlayActor(store.current, key);

  const completeResolve = (payload) => {
    cleanupActor(getDevCardPlayActorKey(payload));
    onResolveComplete?.(payload);
  };

  return function run(eventOrPayload) {
    const payload = eventOrPayload?.payload ?? eventOrPayload;
    if (!payload || !DEV_CARD_FACE_SVGS[payload.cardType]) return;

    let onPayoutComplete = eventOrPayload?.onComplete;
    const completePayout = () => {
      const callback = onPayoutComplete;
      onPayoutComplete = null;
      callback?.();
    };
    const finishResolve = () => {
      completePayout();
      completeResolve(payload);
    };
    const motionPolicy = getMotionPolicy?.(payload) ?? "full";
    const key = getDevCardPlayActorKey(payload);
    if (motionPolicy === "disabled" || (isDocumentHidden() && !playWhileHidden)) {
      if (payload.phase === "resolve") finishResolve();
      return;
    }

    const layer = getLayer();
    if (!layer || typeof document === "undefined") {
      if (payload.phase === "resolve") finishResolve();
      return;
    }

    if (payload.phase === "start") {
      cleanupActor(key);
      const perspective = getPerspective?.(payload) ?? "opponent";
      const sourceId = getDevCardPlaySourceId({
        playerId: payload.playerId,
        cardType: payload.cardType,
        perspective
      });
      const sourceEl = getSourceEl?.(payload, sourceId) ?? document.getElementById(sourceId);
      const sourceRect = sourceEl?.getBoundingClientRect?.();
      if (!sourceRect) return;
      const parkEl =
        perspective === "local"
          ? null
          : document.getElementById(`p${payload.playerId}-opponent-box`);
      const parkRect = parkEl?.getBoundingClientRect?.() ?? null;
      const localChoice = perspective === "local" && isChoiceDevCardType(payload.cardType);
      const getChoiceDrawerTop = () =>
        getTargetEl?.(payload, "local-resource-choice-drawer")?.getBoundingClientRect?.().top;

      const el = createDevCardElement(payload.cardType);
      const img = el.querySelector("img");
      if (perspective !== "local" && motionPolicy !== "reduced" && img) {
        img.src = DEV_CARD_BACK_SRC;
      }
      layer.appendChild(el);
      const actor = { el, payload };
      store.current.set(key, actor);
      onStart?.(payload);

      const from = getPlayedActorPosition(sourceRect);
      const playedScale = getDevCardPlayedScale(perspective);

      gsap.set(el, {
        x: from.x,
        y: from.y,
        opacity: 0,
        scale:
          (perspective === "local" ? 0.92 : 0.78) /
          PLAYED_CARD_RENDER_MULTIPLIER,
        rotationY: 0
      });

      const playCue = `devcard:${payload.cardType}:play`;
      const flipCue = `devcard:${payload.cardType}:flip`;
      emitCue?.(perspective === "local" ? playCue : flipCue);
      const emitFaceCue = () => emitCue?.(`devcard:${payload.cardType}:face`);
      const startIntro = () => {
        if (actor.resolving || store.current.get(key) !== actor) return;
        const park = getDevCardPlayParkPosition({
          sourceRect,
          perspective,
          parkRect,
          choiceDrawerTop: localChoice ? getChoiceDrawerTop() : undefined,
          choiceViewportWidth: localChoice ? document.documentElement?.clientWidth : undefined,
        });
        if (motionPolicy === "reduced") {
          gsap.set(el, { x: park.x, y: park.y, opacity: 1, scale: playedScale });
          emitFaceCue();
          return;
        }

        actor.intro = gsap
          .timeline()
          .to(el, {
            opacity: 1,
            scale: playedScale * 1.08,
            x: park.x,
            y: park.y,
            duration: START_POP_DURATION,
            ease: "back.out(1.8)"
          })
          .to(el, {
            scale: playedScale,
            duration: START_SETTLE_DURATION,
            ease: "power2.out"
          });
        if (perspective !== "local") {
          actor.intro
            .to(el, {
              rotationY: 90,
              duration: OPPONENT_FLIP_DURATION / 2,
              ease: "power2.in"
            }, `+=${OPPONENT_REVEAL_PAUSE}`)
            .call(() => {
              if (img) img.src = getDevCardFaceSrc(payload.cardType);
              emitFaceCue();
            })
            .set(el, { rotationY: -90 })
            .to(el, {
              rotationY: 0,
              duration: OPPONENT_FLIP_DURATION / 2,
              ease: "back.out(1.4)"
            });
        } else {
          actor.intro.call(emitFaceCue, null, LOCAL_FACE_CUE_AT);
        }
      };

      if (localChoice && getChoiceDrawerTop() == null && afterPaint) {
        // The play cue can arrive before React mounts the choice drawer.
        afterPaint(() => {
          if (getChoiceDrawerTop() == null) afterPaint(startIntro);
          else startIntro();
        });
      } else {
        startIntro();
      }
      return;
    }

    if (payload.phase !== "resolve") return;
    const actor = store.current?.get?.(key);
    if (actor?.resolving) return;
    if (actor) actor.resolving = true;
    const el = actor?.el ?? createDevCardElement(payload.cardType);

    if (payload.cardType !== "knight") {
      const plentyOrigins = payload.cardType === "yearOfPlenty" && getPerspective?.(payload) === "local"
        ? eventOrPayload.plentyOrigins : null;
      let showSpentCard = Boolean(actor?.el);
      if (!actor?.el) {
        const fallbackSource = getSourceEl?.(payload, `p${payload.playerId}-devcards`);
        const fallbackRect = fallbackSource?.getBoundingClientRect?.();
        if (fallbackRect) {
          const from = getPlayedActorPosition(fallbackRect);
          gsap.set(el, {
            x: from.x,
            y: from.y,
            opacity: 1,
            scale: 1 / PLAYED_CARD_RENDER_MULTIPLIER
          });
          layer.appendChild(el);
          store.current?.set?.(key, { el, payload, resolving: true });
          showSpentCard = true;
        } else if (!plentyOrigins?.size) {
          finishResolve();
          return;
        }
      }

      if (payload.cardType === "roadBuilding") {
        emitCue?.(`devcard:${payload.cardType}:resolve`);
      }
      if (motionPolicy === "reduced") {
        finishResolve();
        return;
      }

      const previewDuration = runMonopolySelectionPreview({
        payload,
        actorEl: el,
        layer,
        themeId,
        emitCue
      });
      const flowDuration = runDevCardResourceFlow({
        payload,
        actorEl: el,
        layer,
        getSourceEl,
        plentyOrigins,
        themeId,
        emitCue,
        delayOffset: previewDuration,
        onResourcesComplete: showSpentCard ? completePayout : finishResolve
      });
      if (!showSpentCard) {
        if (!flowDuration) finishResolve();
        return;
      }
      runSpentCardExit({
        el,
        delay: Math.max(previewDuration, flowDuration),
        onComplete: flowDuration ? () => completeResolve(payload) : finishResolve
      });
      return;
    }

    const targetEl =
      getTargetEl?.(payload, `p${payload.playerId}-largest-army`) ??
      document.getElementById(`p${payload.playerId}-largest-army`);
    const targetRect = targetEl?.getBoundingClientRect?.();
    if (!targetRect) {
      finishResolve();
      return;
    }

    if (!actor?.el) {
      const fallbackSource = getSourceEl?.(payload, `p${payload.playerId}-devcards`);
      const fallbackRect = fallbackSource?.getBoundingClientRect?.() ?? targetRect;
      const from = getPlayedActorPosition(fallbackRect);
      gsap.set(el, {
        x: from.x,
        y: from.y,
        opacity: 1,
        scale: 1 / PLAYED_CARD_RENDER_MULTIPLIER
      });
      layer.appendChild(el);
      store.current.set(key, { el, payload, resolving: true });
    }

    const end = getPlayedActorPosition(
      targetRect,
      CARD_WIDTH * 0.52,
      CARD_HEIGHT * 0.52
    );
    emitCue?.(`devcard:${payload.cardType}:resolve`);

    if (motionPolicy === "reduced") {
      finishResolve();
      return;
    }

    gsap
      .timeline({
        // The bot may move the robber before the entrance finishes revealing
        // the Knight. Let that timeline finish before moving the same actor.
        delay: actor?.intro ? Math.max(0, actor.intro.duration() - actor.intro.time()) : 0,
        onComplete: finishResolve
      })
      .to(el, {
        x: end.x,
        y: end.y,
        scale: 0.52 / PLAYED_CARD_RENDER_MULTIPLIER,
        opacity: 0.95,
        duration: 0.58,
        ease: "power2.inOut"
      })
      .to(el, {
        opacity: 0,
        duration: 0.12,
        ease: "power1.out"
      });
  };
}
