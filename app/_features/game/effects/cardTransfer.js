import { gsap } from "gsap";
import { isDocumentHidden } from "../../../../lib/client/visibility";
import { DEV_CARD_BACK_SRC } from "../cards/devCardDisplayUtils";
import { createArrivalCounter, createResourceFlight, followResourceTarget, resourceAnchor, resourceLanding } from "./resourceFlight";
import { reserveOpponentDraw } from "./opponentDraws";

const RESOURCE_CARD_WIDTH = 44;
const RESOURCE_CARD_HEIGHT = 62;
const DEV_CARD_WIDTH = 52;
const DEV_CARD_HEIGHT = 72;
const TRANSFER_STAGGER = 0.045;
const TRANSFER_DURATION = 0.52;
const FADE_DURATION = 0.08;
const POP_IN_DURATION = 0.12;
const POP_SCALE = 1.04;
const MAKE_ROOM_LEAD = .26;
const DUEL_FLIGHT = .46;
// Gap between one wave of cards landing and the next setting off (a port
// trade's given cards, then its received cards).
export const TRANSFER_WAVE_PAUSE = 0.04;

const getCardSize = (kind) =>
  kind === "dev"
    ? { width: DEV_CARD_WIDTH, height: DEV_CARD_HEIGHT }
    : { width: RESOURCE_CARD_WIDTH, height: RESOURCE_CARD_HEIGHT };

// Size the back at its largest so the artwork stays sharp as it rises.
function getDuelDrawLayout() {
  const width = Math.min(156, Math.max(120, window.innerWidth * .12), window.innerWidth * .30, window.innerHeight * .22);
  const height = width * DEV_CARD_HEIGHT / DEV_CARD_WIDTH;
  return {
    size: { width, height },
    from: { x: (window.innerWidth - width) / 2, y: (window.innerHeight - height) / 2 },
  };
}

// A change of turn can recreate the runner. Keep spacing with the effects
// layer, and use actual timeline progress so finishing a hidden tab clears it.
const activeDraws = new WeakMap();

function liftDuelCard(layer, timeline, el, { size, from }) {
  const previous = activeDraws.get(layer);
  const delay = previous ? Math.max(.14, previous.clearAt - previous.timeline.time()) : .14;
  const shade = document.createElement("div");
  shade.className = "pointer-events-none absolute inset-0";
  shade.style.background = `radial-gradient(ellipse ${size.width * 1.72}px ${size.height * 1.38}px at 50% 50%, rgba(16,35,73,.39), transparent)`;
  layer.appendChild(shade);
  layer.appendChild(el);
  gsap.set(shade, { opacity: 0 });
  gsap.set(el, {
    x: from.x, y: from.y + 26,
    opacity: 0, scale: DEV_CARD_WIDTH * .64 / size.width, rotation: -4.5,
  });
  timeline.to(shade, { opacity: 1, duration: .25, ease: "sine.out" }, delay)
    .to(el, { opacity: 1, duration: .085, ease: "power1.out" }, delay)
    .to(el, { y: from.y + 6, scale: 1, rotation: -.9, duration: .30, ease: "power2.out" }, delay)
    .to(el, { y: from.y, rotation: 0, duration: .30, ease: "sine.inOut" });
  activeDraws.set(layer, { timeline, clearAt: timeline.duration() + .24 });
  return shade;
}

const getBankPoint = (size) => {
  if (typeof window === "undefined") return { x: 0, y: 0 };
  return {
    x: window.innerWidth / 2 - size.width / 2,
    y: window.innerHeight * 0.38 - size.height / 2
  };
};

const getPlayerAnchorEl = ({ transfer, endpoint, getEndpointEl, arrival }) => {
  const playerId = endpoint === "from" ? transfer.fromPlayerId : transfer.toPlayerId;
  if (playerId == null) return null;

  const explicitId =
    endpoint === "from" ? transfer.fromElementId : transfer.toElementId;
  if (explicitId) {
    const explicitEl =
      getEndpointEl?.(transfer, explicitId) ?? document.getElementById(explicitId);
    if (explicitEl) return explicitEl;
  }

  if (transfer.kind === "dev") {
    const id = `p${playerId}-devcards`;
    const stack = getEndpointEl?.(transfer, id) ?? document.getElementById(id);
    return stack?.querySelector?.(`[data-draw-slot="${arrival}"]`) ??
      stack?.querySelector?.("[data-stack-front]") ?? stack;
  }

  return resourceAnchor(playerId, transfer.hidden ? null : transfer.resource,
    id => getEndpointEl?.(transfer, id), arrival);
};

const getEndpointPoint = ({ transfer, endpoint, size, getEndpointEl, arrival, resourceDisplay }) => {
  const kind = endpoint === "from" ? transfer.fromKind : transfer.toKind;
  if (kind === "bank" || kind === "discard") return getBankPoint(size);
  const el = getPlayerAnchorEl({ transfer, endpoint, getEndpointEl, arrival });
  const landing = transfer.kind !== "dev" && endpoint === "to"
    ? resourceLanding(el, resourceDisplay, size.width) : null;
  const rect = landing?.rect ?? el?.getBoundingClientRect?.();
  if (!rect) return null;
  return {
    x: rect.left + (rect.width - size.width) / 2,
    y: rect.top + (rect.height - size.height) / 2,
    scale: transfer.kind === "dev" ? Math.min(1, rect.width / size.width)
      : landing?.scale ?? transfer.endScale ?? 0.88,
  };
};

const createCardElement = ({ layer, transfer, size, themeId, resourceDisplay }) => {
  if (transfer.kind !== "dev") {
    return createResourceFlight({
      resource: transfer.hidden ? null : transfer.resource,
      layer, size, themeId, resourceDisplay,
    });
  }

  const el = document.createElement("div");
  el.className = "pointer-events-none drop-shadow-xl";
  el.style.position = "absolute";
  el.style.pointerEvents = "none";
  el.style.width = `${size.width}px`;
  el.style.height = `${size.height}px`;

  const img = document.createElement("img");
  img.alt = "";
  img.draggable = false;
  img.style.display = "block";
  img.style.width = "100%";
  img.style.height = "100%";
  img.style.objectFit = "contain";

  img.src = DEV_CARD_BACK_SRC;
  el.appendChild(img);
  return el;
};

const landingTime = (transfer, start) =>
  start + (transfer.discardSlot ? 0 : POP_IN_DURATION) + (transfer.duration ?? TRANSFER_DURATION);

// Start time, in seconds, of each transfer. Cards in a wave set off a stagger
// apart (a transfer's own `stagger`, else the default); a transfer with a
// higher `wave` waits until every card of the earlier waves has landed, plus a
// short pause.
export function scheduleTransferStarts(transfers = []) {
  const starts = new Array(transfers.length);
  const waves = [...new Set(transfers.map((transfer) => transfer?.wave ?? 0))].sort((a, b) => a - b);
  let waveStart = 0;
  waves.forEach((wave, waveIndex) => {
    let landed = waveStart;
    let slot = 0;
    transfers.forEach((transfer, index) => {
      if ((transfer?.wave ?? 0) !== wave) return;
      starts[index] = waveStart + slot * (transfer?.stagger ?? TRANSFER_STAGGER);
      landed = Math.max(landed, landingTime(transfer, starts[index]));
      slot += 1;
    });
    if (waveIndex < waves.length - 1) waveStart = landed + TRANSFER_WAVE_PAUSE;
  });
  return starts;
}

export function createCardTransferRunner({
  getLayerEl,
  getEndpointEl,
  resolveTransfers,
  playWhileHidden = false,
  emitCue,
  resourceDisplay,
  themeId,
  setOpponentDraws
} = {}) {
  return function run(eventOrPayload, onAllLanded) {
    const payload = eventOrPayload?.payload ?? eventOrPayload;
    if (!payload || (isDocumentHidden() && !playWhileHidden) || typeof document === "undefined") return onAllLanded?.();

    const layer = getLayerEl?.();
    if (!layer) return onAllLanded?.();

    const transfers = resolveTransfers?.(payload) ?? payload.transfers ?? [];
    if (!Array.isArray(transfers) || transfers.length === 0) return onAllLanded?.();
    const starts = scheduleTransferStarts(transfers);
    const reducedMotion = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    let remaining = transfers.length;
    const settleCard = () => { if (--remaining === 0) onAllLanded?.(); };

    const nextArrival = createArrivalCounter();
    transfers.forEach((transfer, index) => {
      const slot = transfer.discardSlot;
      const cue = transfer.cueName ?? "resource:travel:start";
      if (reducedMotion) {
        if (index === 0) emitCue?.(cue);
        return settleCard();
      }
      const devDraw = transfer.kind === "dev" && transfer.toKind === "player";
      const lift = devDraw && payload.isDuel ? getDuelDrawLayout() : null;
      const size = lift?.size ?? slot?.rect ?? getCardSize(transfer.kind);
      const from = lift?.from ?? (slot ? { x: slot.rect.left, y: slot.rect.top } : getEndpointPoint({
        transfer,
        endpoint: "from",
        size,
        getEndpointEl
      }));
      const arrival = devDraw ? payload.effectId : nextArrival(transfer.toPlayerId, transfer.resource);
      const destination = () => getEndpointPoint({
        transfer,
        arrival,
        endpoint: "to",
        size,
        resourceDisplay: layer.dataset?.resourceDisplay ?? resourceDisplay,
        getEndpointEl
      });
      const to = destination();
      if (!from || !to) return settleCard();
      const draw = devDraw && reserveOpponentDraw(setOpponentDraws, transfer.toPlayerId, arrival);
      const el = createCardElement({ layer, transfer, size, themeId, resourceDisplay });
      let shade;
      // The bank keeps its displayed resource. Its flying copy appears when
      // the receive wave starts, after the offered resources have landed.
      const copyFromBank = slot && transfer.fromKind === "bank";
      const departingFace = copyFromBank ? null : slot?.face;
      if (departingFace) departingFace.dataset.discardDeparting = payload.effectId;
      let landed = false;
      const land = () => {
        if (landed) return;
        landed = true;
        if (draw) draw.land();
        settleCard();
      };
      const finish = () => {
        el.remove();
        if (shade) {
          shade.remove();
          if (activeDraws.get(layer)?.timeline === timeline) activeDraws.delete(layer);
        }
        if (departingFace && departingFace.dataset.discardDeparting === payload.effectId) {
          delete departingFace.dataset.discardDeparting;
        }
        land(); // An interrupted flight also releases its drawer.
      };

      const timeline = gsap.timeline({
        delay: starts[index],
        onComplete: finish,
        onInterrupt: finish,
      });
      if (lift) {
        shade = liftDuelCard(layer, timeline, el, lift);
      } else {
        layer.appendChild(el);
        gsap.set(el, {
          x: from.x,
          y: from.y,
          opacity: departingFace ? 1 : 0,
          scale: slot ? 1 : transfer.startScale ?? 0.82,
          rotation: slot ? 0 : index % 2 === 0 ? -2 : 2
        });
        if (copyFromBank) timeline.set(el, { opacity: 1 });
        if (!slot) {
          timeline.to(el, {
            opacity: 1,
            scale: POP_SCALE,
            duration: POP_IN_DURATION,
            ease: "back.out(1.8)"
          });
        }
      }
      const departure = timeline.duration();
      const departureScale = lift || slot ? 1 : POP_SCALE;
      timeline.call(() => {
        if (transfer.toKind === "discard") emitCue?.(cue, { sequenceIndex: index });
        else emitCue?.(cue);
      })
        .to(el, {
          // The hand can shift mid-flight, especially when a winning draw
          // removes the turn controls from the opponent's panel.
          ...(transfer.toKind === "player"
            ? { onUpdate: followResourceTarget(el, from, destination, to, departureScale) }
            : { ...to, scale: transfer.endScale ?? 0.88 }),
          rotation: 0,
          duration: lift ? DUEL_FLIGHT : transfer.duration ?? TRANSFER_DURATION,
          ease: "power2.inOut",
          onComplete: land
        });
      if (draw) timeline.call(draw.approach, [], timeline.duration() - MAKE_ROOM_LEAD);
      if (shade) timeline.to(shade, { opacity: 0, duration: .24, ease: "sine.inOut" }, departure - .07);
      timeline.to(el, { opacity: 0, duration: FADE_DURATION, ease: "power1.out" });
    });
  };
}
