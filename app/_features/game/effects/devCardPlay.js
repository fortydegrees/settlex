import { gsap } from "gsap";
import { isDocumentHidden } from "../../../../lib/client/visibility";
import { isChoiceDevCardType } from "../../../../lib/game-runtime/moves/devCardFlow";
import { removeDevCardPlayActor } from "./devCardPlayPresentation";
import { createArrivalCounter, createResourceFlight, createResourceImage, resourceAnchor, resourceLanding } from "./resourceFlight";
import { DEV_CARD_SVGS } from "../cards/devCardDisplayUtils";

const DEV_CARD_BACK_SRC = "/svgs/cards/development/card_devcardback.svg";
const CARD_WIDTH = 52;
const CARD_HEIGHT = 72;
// Render the temporary actor at its settled size. Safari/WebKit can otherwise
// rasterize the filtered SVG at 52x72 and enlarge that backing layer at scale 2.
const PLAYED_CARD_RENDER_MULTIPLIER = 2;
const PLAYED_CARD_WIDTH = CARD_WIDTH * PLAYED_CARD_RENDER_MULTIPLIER;
const PLAYED_CARD_HEIGHT = CARD_HEIGHT * PLAYED_CARD_RENDER_MULTIPLIER;
const RESOURCE_CARD_WIDTH = 44;
const RESOURCE_CARD_HEIGHT = 62;
const CARD_CLASS = "pointer-events-none drop-shadow-xl";
const FLOAT_SHADOW =
  "drop-shadow(0 12px 18px rgba(15, 23, 42, .28)) drop-shadow(0 3px 5px rgba(15, 23, 42, .22))";
const PLAYED_CARD_GAP = 12;
const OPPONENT_REVEAL_PAUSE = 0.3;
const OPPONENT_FLIP_DURATION = 0.42;
const START_POP_DURATION = 0.36;
const START_SETTLE_DURATION = 0.18;
// Your own card is face up from the start; its sound lands once the card has
// mostly popped out of your hand. An opponent's sounds when its face turns up.
export const LOCAL_FACE_CUE_AT = 0.2;
const RESOURCE_FLOW_DELAY = 0.12;
const RESOURCE_FLOW_FADE_DURATION = 0.08;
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
    stagger: 0.14,
    popFromScale: 0.2,
    popScale: 1.16,
    travelScale: 0.9,
    popDuration: 0.18,
    holdDuration: 0.32,
    travelDuration: 0.5,
    hoverSpreadX: 52,
    hoverOffsetY: -8,
    simultaneousTravel: true
  }
});
// A local pick travels only from the open drawer to the hand just below it.
const PICKER_PAYOUT = {
  ...RESOURCE_FLOW_DEFAULT_CONFIG, stagger: 0.085, popFromScale: 0.82,
  popScale: 1.04, popDuration: 0.14, holdDuration: 0.07,
  hoverOffsetY: -10, travelDuration: 0.38, simultaneousTravel: true,
};

const getCenterPosition = (rect, width = CARD_WIDTH, height = CARD_HEIGHT) => ({
  x: rect.left + rect.width / 2 - width / 2,
  y: rect.top + rect.height / 2 - height / 2
});

// GSAP scales around the centre. Position the full element even when the
// visible face has shrunk to the size of the army icon.
const getPlayedActorPosition = rect => getCenterPosition(rect, PLAYED_CARD_WIDTH, PLAYED_CARD_HEIGHT);

const getDevCardFaceSrc = (cardType) =>
  DEV_CARD_SVGS[cardType] ?? DEV_CARD_BACK_SRC;

const createDevCardElement = (cardType) => {
  const el = document.createElement("div");
  el.className = CARD_CLASS;
  el.dataset.playedCard = cardType;
  el.ariaHidden = "true";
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

const createResourceCardElement = (layer, resource, themeId, resourceDisplay) =>
  createResourceFlight({
    layer, resource, themeId, resourceDisplay,
    size: { width: RESOURCE_CARD_WIDTH, height: RESOURCE_CARD_HEIGHT },
  });

const getResourceEndpointEl = ({ playerId, resource, getSourceEl, payload, arrival }) =>
  resourceAnchor(playerId, resource, id => getSourceEl?.(payload, id), arrival);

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

const getHoverPosition = ({ start, index, count, config, spread = config.hoverSpreadX }) => ({
  x: start.x + (index - (count - 1) / 2) * spread,
  y: start.y + config.hoverOffsetY
});

const runSpentCardExit = ({ el, delay, emitCue, onComplete }) => {
  gsap.timeline({ delay, onComplete })
    .call(() => emitCue?.())
    .to(el, { y: "-=12", scale: "*=0.82", opacity: 0, duration: 0.24, ease: "power1.in" });
};

// Keep the result attached to its card. A zero-card Monopoly must never
// look like a resource was dealt, or leave a stray face on the board.
function addPlayBadge(el) {
  const badge = document.createElement("span");
  badge.className = "settlehex-ui-pane type-action absolute bottom-0 left-1/2 flex w-max -translate-x-1/2 translate-y-1/3 items-center gap-ui-1.5 whitespace-nowrap rounded-pill px-ui-3 py-ui-1";
  el.appendChild(badge);
  return badge;
}

function showMonopolyResult({ payload, actorEl, layer, themeId, resourceDisplay, emitCue, delay }) {
  if (payload.cardType !== "monopoly" || !payload.resource) return 0;
  const count = payload.totalTransferred ?? payload.transfers?.reduce((n, t) => n + t.count, 0);
  if (count == null) return 0;
  const badge = addPlayBadge(actorEl);
  const img = createResourceImage({
    resource: payload.resource, themeId, resourceDisplay: layer.dataset?.resourceDisplay ?? resourceDisplay,
  });
  img.className = "h-8 w-6 object-contain";
  img.dataset.resourceFlight = payload.resource;
  const amount = document.createElement("span");
  amount.textContent = `×${count}`;
  badge.appendChild(img);
  badge.appendChild(amount);
  gsap.set(badge, { opacity: 0, scale: 0.82 });
  gsap.timeline({ delay })
    .call(() => emitCue?.("resource:pop:start"))
    .to(badge, { opacity: 1, scale: 1, duration: 0.22, ease: "back.out(1.5)" });
  return count ? 0.24 : 0.92;
}

const runDevCardResourceFlow = ({
  payload,
  actorEl,
  settledCard,
  layer,
  getSourceEl,
  plentyOrigins,
  themeId,
  resourceDisplay,
  emitCue,
  delayOffset = 0,
  onResourcesComplete
}) => {
  const flowCards = getResourceFlowCards(payload);
  if (flowCards.length === 0) return 0;
  const neutralStart = settledCard ?? getActorCenter(actorEl);
  const config = plentyOrigins?.size ? PICKER_PAYOUT
    : RESOURCE_FLOW_CONFIG_BY_CARD[payload.cardType] ?? RESOURCE_FLOW_DEFAULT_CONFIG;
  const delay = delayOffset + (plentyOrigins?.size ? 0 : RESOURCE_FLOW_DELAY);
  const finalPopStart = config.stagger * Math.max(0, flowCards.length - 1);
  const flights = [];
  let activeAnimations = 0;

  const nextArrival = createArrivalCounter();
  flowCards.forEach((card, index) => {
    const sourceEl = card.fromPlayerId != null
      ? getResourceEndpointEl({
          playerId: card.fromPlayerId,
          resource: card.resource,
          getSourceEl,
          payload
        })
      : null;
    const arrival = nextArrival(card.toPlayerId, card.resource);
    const endpoint = () => getResourceEndpointEl({
      playerId: card.toPlayerId,
      resource: card.resource,
      arrival,
      getSourceEl,
      payload
    });
    const pickerRect = plentyOrigins?.get(card.resource);
    const start = pickerRect ? getCenterPosition(pickerRect, RESOURCE_CARD_WIDTH, RESOURCE_CARD_HEIGHT)
      : getActorCenter(sourceEl) ?? neutralStart;
    const landing = () => resourceLanding(
      endpoint(), layer.dataset?.resourceDisplay ?? resourceDisplay, RESOURCE_CARD_WIDTH
    );
    const end = landing()?.rect;
    if (!start || !end) return;
    const hover = getHoverPosition({
      start,
      index,
      count: flowCards.length,
      config,
      // Two identical picks leave the same spot. Separate them while they
      // rise so both are readable before taking their own places in hand.
      spread: pickerRect && flowCards[0].resource === flowCards[1]?.resource ? 24 : undefined
    });
    const holdDuration = config.simultaneousTravel
      ? config.holdDuration + Math.max(0, finalPopStart - index * config.stagger)
      : config.holdDuration;

    const el = createResourceCardElement(layer, card.resource, themeId, resourceDisplay);
    layer.appendChild(el);
    flights.push(el);
    activeAnimations += 1;
    gsap.set(el, {
      x: start.x,
      y: start.y,
      opacity: 0,
      scale: config.popFromScale,
      rotation: index % 2 === 0 ? -2 : 2
    });
    const move = gsap.quickSetter(el, "css");
    const finish = () => {
      activeAnimations -= 1;
      // The hand receives the whole payout together. Keep earlier arrivals
      // visible in their reserved spaces until the last one has landed.
      if (activeAnimations === 0) {
        flights.forEach(flight => flight.remove());
        onResourcesComplete?.();
      }
    };
    gsap
      .timeline({ delay: delay + index * config.stagger, onComplete: finish, onInterrupt: finish })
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
        onUpdate() {
          const target = landing();
          const to = getCenterPosition(target?.rect ?? end, RESOURCE_CARD_WIDTH, RESOURCE_CARD_HEIGHT);
          const scale = target?.scale ?? config.travelScale;
          move({
            x: hover.x + (to.x - hover.x) * this.ratio,
            y: hover.y + (to.y - hover.y) * this.ratio,
            scale: 1 + (scale - 1) * this.ratio,
          });
        },
        rotation: 0,
        duration: config.travelDuration,
        ease: "power2.inOut"
      })
      .to(el, {
        opacity: () => landing()?.scale != null ? 1 : 0,
        duration: RESOURCE_FLOW_FADE_DURATION,
        ease: "power1.out"
      });
  });

  if (flights.length === 0) return 0;
  return (
    delay +
    finalPopStart +
    config.popDuration +
    config.holdDuration +
    config.travelDuration +
    RESOURCE_FLOW_FADE_DURATION
  );
};

export const getDevCardPlayActorKey = (payload = {}) =>
  payload.effectId ?? `devcard:${payload.cardType}:${payload.playerId}`;

export const getDevCardPlaySourceId = ({ playerId }) => `p${playerId}-devcards`;

export const getDevCardPlayedScale = (perspective, viewportWidth) => {
  if (!viewportWidth || viewportWidth >= 1024) return 1;
  const width = viewportWidth < 640 ? Math.max(64, Math.min(76, viewportWidth * .185)) : 88;
  return width / PLAYED_CARD_WIDTH;
};

export const getDevCardPlayParkPosition = ({
  sourceRect, perspective, parkRect = null, choiceDrawerTop, dockTop, viewportWidth,
}) => {
  const scale = getDevCardPlayedScale(perspective, viewportWidth);
  const visualHeight = PLAYED_CARD_HEIGHT * scale;
  const inset = PLAYED_CARD_WIDTH * scale / 2 + PLAYED_CARD_GAP;
  const anchor = parkRect ?? sourceRect;
  const center = anchor.left + anchor.width / 2;
  const centerX = viewportWidth ? Math.max(inset, Math.min(center, viewportWidth - inset)) : center;
  const bottom = (choiceDrawerTop ?? dockTop ?? sourceRect.top) - 24;
  const centerY = perspective === "local" ? bottom - visualHeight / 2
    : (sourceRect.bottom ?? sourceRect.top + sourceRect.height) + visualHeight / 2 + 16;
  return { x: centerX - PLAYED_CARD_WIDTH / 2, y: centerY - PLAYED_CARD_HEIGHT / 2 };
};

export function createDevCardPlayRunner({
  layerEl,
  getLayerEl,
  getSourceEl,
  getTargetEl,
  getPerspective,
  getPlayedCardSlot,
  getMotionPolicy,
  actorStore,
  afterPaint,
  playWhileHidden = false,
  emitCue,
  onStart,
  onResolveComplete,
  resourceDisplay,
  themeId
} = {}) {
  const getLayer = () => (getLayerEl ? getLayerEl() : layerEl);
  const store = actorStore ?? { current: new Map() };

  const cleanupActor = (key) => removeDevCardPlayActor(store.current, key);

  const completeResolve = (payload, onAwardComplete) => {
    cleanupActor(getDevCardPlayActorKey(payload));
    onResolveComplete?.(payload, onAwardComplete);
  };

  return function run(eventOrPayload) {
    const payload = eventOrPayload?.payload ?? eventOrPayload;
    if (!payload || payload.cardType === "victoryPoint" || !Object.hasOwn(DEV_CARD_SVGS, payload.cardType)) return;

    let onPayoutComplete = eventOrPayload?.onComplete;
    const completePayout = () => {
      const callback = onPayoutComplete;
      onPayoutComplete = null;
      callback?.();
    };
    const finishResolve = () => {
      completePayout();
      completeResolve(payload, eventOrPayload?.onAwardComplete);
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

    const perspective = getPerspective?.(payload) ?? "opponent";
    const viewportWidth = document.documentElement?.clientWidth;
    const slot = getPlayedCardSlot?.(perspective);
    const playedScale = slot ? slot.width / PLAYED_CARD_WIDTH : getDevCardPlayedScale(perspective, viewportWidth);
    const inSlot = ({ centerX, centerY }) => ({
      x: centerX - PLAYED_CARD_WIDTH / 2, y: centerY - PLAYED_CARD_HEIGHT / 2,
    });
    const localChoice = perspective === "local" && isChoiceDevCardType(payload.cardType);
    const getChoiceDrawerTop = () =>
      getTargetEl?.(payload, "local-resource-choice-drawer")?.getBoundingClientRect?.().top;
    const getPark = sourceRect => slot ? inSlot(slot) : getDevCardPlayParkPosition({
      sourceRect, perspective, viewportWidth,
      parkRect: perspective !== "local"
        ? document.getElementById(`p${payload.playerId}-opponent-box`)?.getBoundingClientRect?.() : null,
      choiceDrawerTop: localChoice ? getChoiceDrawerTop() : undefined,
      dockTop: perspective === "local"
        ? document.querySelector?.('[data-dock-action="devCard"]')?.getBoundingClientRect().top : undefined,
    });

    if (payload.phase === "start") {
      cleanupActor(key);
      const sourceId = getDevCardPlaySourceId(payload);
      const sourceEl = getSourceEl?.(payload, sourceId) ?? document.getElementById(sourceId);
      // Launch from the chosen face. The hand still anchors the parked card,
      // even when a phone tray closes or the last copy leaves a stack.
      const face = perspective === "local" && eventOrPayload.localCardRect?.width > 0
        ? eventOrPayload.localCardRect : null;
      const sourceRect = sourceEl?.getBoundingClientRect?.() ?? face;
      if (!sourceRect) return;
      const el = createDevCardElement(payload.cardType);
      const img = el.querySelector("img");
      if (perspective !== "local" && motionPolicy !== "reduced" && img) {
        img.src = DEV_CARD_BACK_SRC;
      }
      layer.appendChild(el);
      const actor = { el, payload };
      if (slot) {
        // A layout change may move the slot mid-choice. Keep the same actor,
        // including any remaining-road badge and the existing cue timeline.
        actor.reposition = () => {
          if (actor.resolving || store.current.get(key) !== actor) return;
          const next = getPlayedCardSlot(perspective);
          actor.park = inSlot(next);
          gsap.set(el, { ...actor.park, scale: next.width / PLAYED_CARD_WIDTH });
        };
      }
      if (perspective === "local" && payload.cardType === "roadBuilding" && payload.pendingRoads > 0) {
        const badge = addPlayBadge(el);
        badge.style.opacity = "0";
        if (motionPolicy === "full") badge.style.transition = "opacity var(--settlehex-ui-motion-fade)";
        actor.badge = badge;
        actor.showRoadsLeft = count => {
          const text = `${count} left`;
          if (badge.textContent === text) return;
          const label = document.createElement("span");
          label.className = "settlehex-ui-motion-arrive";
          label.textContent = text;
          badge.replaceChildren(label);
        };
        actor.showRoadsLeft(payload.pendingRoads);
      }
      store.current.set(key, actor);
      onStart?.(payload);

      const from = getPlayedActorPosition(face ?? sourceRect);

      gsap.set(el, {
        x: from.x,
        y: from.y,
        opacity: face ? 1 : 0,
        scale: face ? face.width / PLAYED_CARD_WIDTH
          : (perspective === "local" ? 0.92 : 0.78) / PLAYED_CARD_RENDER_MULTIPLIER,
        rotationY: 0
      });

      const playCue = `devcard:${payload.cardType}:play`;
      const flipCue = `devcard:${payload.cardType}:flip`;
      emitCue?.(perspective === "local" ? playCue : flipCue);
      const emitFaceCue = () => {
        if (actor.badge) actor.badge.style.opacity = "1";
        emitCue?.(`devcard:${payload.cardType}:face`);
      };
      const startIntro = () => {
        if (actor.intro || actor.resolving || store.current.get(key) !== actor) return;
        const park = getPark(sourceRect);
        actor.park = park;
        if (motionPolicy === "reduced") {
          gsap.set(el, { x: park.x, y: park.y, opacity: 1, scale: playedScale });
          emitFaceCue();
          return;
        }

        // The phone tray collapses as the choice drawer opens. Track that
        // movement during the lift so the card settles next to the picker.
        const followY = !slot && (localChoice || (perspective === "local" && viewportWidth < 640))
          ? gsap.quickSetter(el, "y", "px") : null;
        actor.intro = gsap
          .timeline(slot ? { onComplete: actor.reposition } : undefined)
          .to(el, {
            opacity: 1,
            scale: playedScale * 1.035,
            x: park.x,
            y: park.y,
            duration: START_POP_DURATION,
            ease: "power2.out",
            onUpdate: followY ? function () {
              actor.park = getPark(sourceRect);
              followY(from.y + (actor.park.y - from.y) * this.ratio);
            } : undefined,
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
              ease: "sine.in"
            }, `+=${OPPONENT_REVEAL_PAUSE}`)
            .call(() => {
              if (img) img.src = getDevCardFaceSrc(payload.cardType);
              emitFaceCue();
            })
            .set(el, { rotationY: -90 })
            .to(el, {
              rotationY: 0,
              duration: OPPONENT_FLIP_DURATION / 2,
              ease: "sine.out"
            })
            // A fast bot can finish its move before the back turns over.
            // Include a readable beat on the face in the minimum intro.
            .to({}, { duration: 0.3 });
        } else {
          actor.intro.call(emitFaceCue, null, LOCAL_FACE_CUE_AT);
        }
      };

      actor.startIntro = startIntro;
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
    if (actor && !actor.intro && motionPolicy === "full") actor.startIntro?.();
    if (actor) actor.resolving = true;
    const el = actor?.el ?? createDevCardElement(payload.cardType);
    // Only wait out an unfinished entrance. A player who has taken time to
    // choose should see the result immediately on confirmation.
    const wait = actor?.intro ? Math.max(0, actor.intro.duration() - actor.intro.time()) : 0;

    if (payload.cardType !== "knight") {
      const roadCue = payload.cardType === "roadBuilding" ? () => emitCue?.("devcard:roadBuilding:resolve") : null;
      if (motionPolicy === "reduced" || (roadCue && !actor)) {
        roadCue?.();
        finishResolve();
        return;
      }

      const plentyOrigins = payload.cardType === "yearOfPlenty" && perspective === "local"
        ? eventOrPayload.plentyOrigins : null;
      let showSpentCard = Boolean(actor?.el);
      let settled = wait > 0 ? actor?.park : null;
      if (!actor?.el) {
        // A reconnect may start with a choice already open. Restore the
        // played face above the hand without replaying the original lift.
        const fallbackSource = getSourceEl?.(payload, getDevCardPlaySourceId(payload));
        const fallbackRect = fallbackSource?.getBoundingClientRect?.();
        if (fallbackRect) {
          settled = getPark(fallbackRect);
          gsap.set(el, { ...settled, opacity: 0, scale: playedScale });
          layer.appendChild(el);
          gsap.to(el, { opacity: 1, duration: 0.16, ease: "power1.out" });
          store.current.set(key, { el, payload, resolving: true });
          showSpentCard = true;
        } else if (!plentyOrigins?.size) {
          finishResolve();
          return;
        }
      }

      const previewDuration = showMonopolyResult({
        payload,
        actorEl: el,
        layer,
        themeId,
        resourceDisplay,
        emitCue,
        delay: wait,
      });
      const flowDuration = runDevCardResourceFlow({
        payload,
        actorEl: el,
        settledCard: settled ? getCenterPosition({
          left: settled.x, top: settled.y, width: PLAYED_CARD_WIDTH, height: PLAYED_CARD_HEIGHT,
        }, RESOURCE_CARD_WIDTH, RESOURCE_CARD_HEIGHT) : null,
        layer,
        getSourceEl,
        plentyOrigins,
        themeId,
        resourceDisplay,
        emitCue,
        delayOffset: wait + previewDuration,
        onResourcesComplete: showSpentCard ? completePayout : finishResolve
      });
      if (!showSpentCard) {
        if (!flowDuration) finishResolve();
        return;
      }
      runSpentCardExit({
        el,
        emitCue: roadCue,
        delay: Math.max(wait + previewDuration, flowDuration),
        onComplete: flowDuration ? () => completeResolve(payload) : finishResolve
      });
      return;
    }

    const targetEl =
      getTargetEl?.(payload, `p${payload.playerId}-largest-army`) ??
      document.getElementById(`p${payload.playerId}-largest-army`);
    const target = targetEl?.querySelector?.("img") ?? targetEl;
    const targetRect = target?.getBoundingClientRect?.();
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

    const soundReturn = () => emitCue?.("devcard:knight:resolve");
    if (motionPolicy === "reduced") {
      soundReturn();
      finishResolve();
      return;
    }

    // Take a shallow arc over the dock and meet the live army icon. A steal
    // or the last played card can still be changing the width of the hand.
    const move = gsap.quickSetter(el, "css");
    let origin;
    gsap
      .timeline({ delay: wait, onComplete: finishResolve })
      .call(() => {
        soundReturn();
        origin = getPlayedActorPosition(el.getBoundingClientRect());
      })
      .to(el, {
        onUpdate() {
          const end = getPlayedActorPosition(target.getBoundingClientRect());
          const t = this.ratio;
          move({
            x: origin.x + (end.x - origin.x) * t,
            y: origin.y + (end.y - origin.y) * t - 42 * Math.sin(Math.PI * t),
          });
        },
        scale: targetRect.width / PLAYED_CARD_WIDTH,
        duration: 0.54,
        ease: "power2.inOut",
      })
      .to(el, { opacity: 0, duration: 0.12, ease: "power1.in" }, "-=0.08");
  };
}
