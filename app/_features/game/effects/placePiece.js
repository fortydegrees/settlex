import { gsap } from "gsap";
import { buildRenderMaps } from "../board/renderMaps";
import {
  getEdgeDelta,
  getEdgeTransform,
  getNodeDelta,
  SQRT3,
  tilePixelVector
} from "../board/coordinates";
import { isDocumentHidden } from "../../../../lib/client/visibility";
import { getPlacementEffectDuration, PLACE_PIECE_DEFAULT_TUNING } from "./placePieceDefaults";
import { getBackgroundImageWithFallback } from "../../theme/themes";
import { getPieceSvgFile } from "../../theme/pieceAssets.js";

const PIECE_SCALE = 0.8;
const PIECE_OFFSET_X = 0.5;
const PIECE_OFFSET_Y = 0.63;

const SHADOW_GRADIENT =
  "radial-gradient(50% 50% at 50% 50%, rgba(0,0,0,0.4) 0%, rgba(0,0,0,0.18) 45%, rgba(0,0,0,0) 70%)";

const DUST_GRADIENT =
  "radial-gradient(50% 50% at 50% 50%, rgba(255,255,255,0.85) 0%, rgba(255,255,255,0.35) 40%, rgba(255,255,255,0) 70%)";

const CITY_GLOW =
  "radial-gradient(closest-side, white 20%, rgba(255, 247, 190, .88) 38%, rgba(255, 214, 90, .32) 60%, transparent 100%)";

function createRing({ size, x, y, gradient, zIndex }) {
  const ring = document.createElement("div");
  ring.style.position = "absolute";
  ring.style.left = `${x - size / 2}px`;
  ring.style.top = `${y - size / 2}px`;
  ring.style.width = `${size}px`;
  ring.style.height = `${size}px`;
  ring.style.borderRadius = "999px";
  ring.style.background = gradient;
  ring.style.pointerEvents = "none";
  ring.style.zIndex = `${zIndex ?? 1000}`;
  return ring;
}

function createBuildingEl(type, { size, x, y, color, themeId }) {
  const pieceFile = getPieceSvgFile(type, color);
  const el = document.createElement("div");
  el.style.position = "absolute";
  el.style.width = `${size}px`;
  el.style.height = `${size}px`;
  el.style.left = `${x - size * PIECE_OFFSET_X}px`;
  el.style.top = `${y - size * PIECE_OFFSET_Y}px`;
  el.style.backgroundImage = getBackgroundImageWithFallback(
    themeId,
    pieceFile
  );
  el.style.backgroundRepeat = "no-repeat";
  el.style.backgroundSize = "cover";
  el.style.backgroundPosition = "center";
  el.style.pointerEvents = "none";
  el.style.zIndex = "1001";
  return el;
}

function createRoadWrapper({ size, x, y }) {
  const el = document.createElement("div");
  el.style.position = "absolute";
  el.style.width = `${size}px`;
  el.style.height = `${size}px`;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  el.style.pointerEvents = "none";
  el.style.zIndex = "1001";
  return el;
}

function createRoadInner({ size, transform, color, themeId }) {
  const el = document.createElement("div");
  el.style.width = `${size}px`;
  el.style.height = `${size * 0.2}px`;
  el.style.transform = transform;
  el.style.backgroundImage = getBackgroundImageWithFallback(
    themeId,
    getPieceSvgFile("road", color)
  );
  el.style.backgroundRepeat = "no-repeat";
  el.style.backgroundSize = "contain";
  el.style.pointerEvents = "none";
  return el;
}

function resolveNodePlacement({ nodeId, nodeRenderById, size, center }) {
  const renderNode = nodeRenderById[String(nodeId)];
  if (!renderNode) return null;
  const [centerX, centerY] = center;
  const w = SQRT3 * size;
  const h = 2 * size;
  const [tileX, tileY] = tilePixelVector(renderNode.tile_coordinate, size, centerX, centerY);
  const [deltaX, deltaY] = getNodeDelta(renderNode.direction, w, h);
  return {
    x: tileX + deltaX,
    y: tileY + deltaY
  };
}

function resolveEdgePlacement({ edgeId, edgeRenderById, size, center }) {
  const renderEdge = edgeRenderById[edgeId];
  if (!renderEdge) return null;
  const [centerX, centerY] = center;
  const w = SQRT3 * size;
  const h = 2 * size;
  const [tileX, tileY] = tilePixelVector(renderEdge.tile_coordinate, size, centerX, centerY);
  const [deltaX, deltaY] = getEdgeDelta(renderEdge.direction, w, h);
  return {
    tileX,
    tileY,
    dustX: tileX + deltaX,
    dustY: tileY + deltaY,
    direction: renderEdge.direction
  };
}

function getPlacementStartYOffset({
  payload,
  layerEl,
  finalElementTop,
  elementSize,
  dropPx
}) {
  if (payload?.startFrom === "viewport-top") {
    const layerRect = layerEl.getBoundingClientRect?.();
    const layerTop = layerRect?.top ?? 0;
    return Math.min(-dropPx, -elementSize - layerTop - finalElementTop);
  }

  return -dropPx;
}

function removeElements(elements) {
  elements.forEach((element) => element?.remove?.());
}

// The effect queue and React can finish on different frames. Keep the
// landed artwork until the board has committed that exact piece.
export function createPieceHandoff() {
  const waiting = new Map();
  const release = (key) => {
    removeElements(waiting.get(key).elements);
    waiting.delete(key);
  };
  return {
    hold(key, type, elements, onCommit) {
      if (waiting.has(key)) release(key);
      waiting.set(key, { type, elements, onCommit });
    },
    commit(placed) {
      for (const [key, { type, onCommit }] of waiting) {
        // A fast upgrade can skip the static settlement altogether. An
        // older settlement at the same node cannot replace a landed city.
        const current = placed.get(key);
        if (current === type || (type === "settlement" && current === "city")) {
          release(key);
          onCommit?.();
        }
      }
    },
    clear() {
      for (const key of waiting.keys()) release(key);
    }
  };
}

function runNodePlacementAnimation({
  pieceEl,
  shadowEl,
  dustEl,
  tuning,
  startYOffset,
  emitCue,
  cueName,
  createTimeline
}) {
  gsap.set(pieceEl, { y: startYOffset, scale: 1.04, opacity: 0 });
  gsap.set(shadowEl, { scale: tuning.shadowScaleFrom, opacity: 0 });
  gsap.set(dustEl, { scale: tuning.dustScaleFrom, opacity: 0 });

  createTimeline([pieceEl, dustEl, shadowEl])
    .to(pieceEl, {
      y: 0,
      opacity: 1,
      duration: tuning.dropDuration,
      ease: tuning.easeDrop
    })
    .to(
      shadowEl,
      {
        scale: tuning.shadowScaleTo,
        opacity: tuning.shadowOpacity,
        duration: tuning.dropDuration,
        ease: tuning.shadowEase
      },
      "<"
    )
    .add(() => emitCue?.(cueName))
    .fromTo(
      dustEl,
      { scale: tuning.dustScaleFrom, opacity: tuning.dustOpacity },
      {
        scale: tuning.dustScaleTo,
        opacity: 0,
        duration: tuning.dustDuration,
        ease: tuning.easeDust
      },
      "<"
    )
    .to(
      shadowEl,
      {
        opacity: 0,
        duration: tuning.shadowFadeOutDuration,
        ease: "power1.out"
      },
      "<"
    )
    .to(
      pieceEl,
      {
        scaleX: tuning.squishScaleX,
        scaleY: tuning.squishScaleY,
        duration: tuning.squishDuration,
        ease: tuning.easeSquish
      },
      "<"
    )
    .to(pieceEl, {
      scaleX: 1,
      scaleY: 1,
      duration: tuning.settleDuration,
      ease: tuning.easeSettle
    })
    .to(pieceEl, {
      opacity: 1,
      duration: tuning.postHoldDuration,
      ease: "none"
    });
}

function runCityUpgradeAnimation({
  settlementEl,
  cityEl,
  shadowEl,
  glowEl,
  isObserver,
  tuning,
  liftPx,
  emitCue,
  createTimeline
}) {
  const timeline = createTimeline([settlementEl, cityEl, shadowEl, glowEl]);
  const reducedMotion = typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  // The builder gets an immediate lift. A short wind-up draws observers' eyes
  // to the house before it leaves the board.
  const lead = isObserver ? tuning.upgradeLeadDuration : 0;
  const top = reducedMotion ? 0 : lead + tuning.upgradeLiftDuration;
  const drop = top + tuning.upgradeChangeDuration;
  const impact = reducedMotion ? drop : drop + tuning.upgradeDropDuration;

  gsap.set([glowEl, shadowEl], { opacity: 0 });
  gsap.set([settlementEl, cityEl], { transformOrigin: "50% 90%" });
  gsap.set(cityEl, { opacity: 0 });
  if (!reducedMotion) {
    if (lead) {
      timeline.to(settlementEl, {
        scaleX: 1.06, scaleY: 0.86, duration: lead, ease: "power2.in"
      }, 0);
    }
    // A hidden tab finishes both beats at once. Keep just the landing there.
    timeline.call(() => {
      if (!isDocumentHidden()) emitCue?.("build:city:lift");
    }, null, lead);
    // Line the roof up with the city's tower as the side wing appears.
    timeline.to(settlementEl, {
      xPercent: -15, y: -liftPx, scaleX: 0.96, scaleY: 1.06,
      duration: tuning.upgradeLiftDuration, ease: "power2.out"
    }, lead);
    gsap.set(cityEl, { y: -liftPx, scaleX: 1, scaleY: 1.06 });
    timeline
      .to(cityEl, {
        scaleX: 1.12, scaleY: 1.14,
        duration: tuning.upgradeChangeDuration, ease: "power1.out"
      }, top)
      .to(cityEl, {
        y: 0, scaleX: 1.1, scaleY: 0.88,
        duration: tuning.upgradeDropDuration, ease: tuning.easeDrop
      }, drop)
      .to(cityEl, {
        scaleX: 1, scaleY: 1, duration: tuning.settleDuration, ease: "back.out(2)"
      }, impact)
      .to(shadowEl, { opacity: 0.65, scale: 1.3, duration: top }, 0)
      .to(shadowEl, { opacity: 0, duration: tuning.shadowFadeOutDuration }, impact)
      .fromTo(glowEl, { scale: tuning.dustScaleFrom, opacity: 0 }, {
        y: -liftPx, scale: 1, opacity: 1, duration: tuning.upgradeLiftDuration, ease: "power1.in"
      }, lead)
      .to(glowEl, { y: 0, duration: tuning.upgradeDropDuration, ease: tuning.easeDrop }, drop)
      .to(glowEl, {
        scale: 1.4, opacity: 0, duration: tuning.dustDuration, ease: "power1.out"
      }, impact);
  }

  // Exchange silhouettes at the same position. Reduced motion only fades in place.
  timeline
    .to(settlementEl, { opacity: 0, duration: tuning.upgradeChangeDuration, ease: "power1.in" }, top)
    .to(cityEl, { opacity: 1, duration: tuning.upgradeChangeDuration, ease: "power1.out" }, top)
    .call(() => emitCue?.("build:city"), null, impact)
    .to(cityEl, { opacity: 1, duration: tuning.postHoldDuration }, getPlacementEffectDuration(tuning));
}

export const shouldUseCityUpgradeReplacementAnimation = ({
  viewerPlayerId,
  actorPlayerId
} = {}) =>
  viewerPlayerId == null ||
  String(actorPlayerId) !== String(viewerPlayerId);

export function createPiecePlacementRunner({
  getLayerEl,
  getLayout,
  getBoardRect,
  getTiles,
  getPlayerColor,
  getViewerPlayerId,
  onPieceLanding,
  handoff,
  emitCue,
  useBoardSpace = false,
  playWhileHidden = false,
  themeId
} = {}) {
  const activeEffects = new Set();
  const createPlacementTimeline = (elements, piece, pieceType, onCommit) => {
    const effect = {
      elements,
      timeline: null
    };
    const cleanup = (completed) => {
      if (!activeEffects.delete(effect)) return;
      if (completed && handoff && !isDocumentHidden()) handoff.hold(piece, pieceType, elements, onCommit);
      else removeElements(elements);
      onPieceLanding?.(piece, false);
    };

    effect.timeline = gsap.timeline({
      onComplete: () => cleanup(true),
      onInterrupt: () => cleanup(false)
    });
    activeEffects.add(effect);
    onPieceLanding?.(piece, true);
    return effect.timeline;
  };
  const cancelAll = () => {
    activeEffects.forEach(({ timeline }) => {
      timeline.kill();
    });
    activeEffects.clear();
  };

  const run = (payload, onCommit) => {
    if (typeof document === "undefined") return;
    if (isDocumentHidden() && !playWhileHidden) return;
    if (!payload) return;

    const layerEl =
      typeof getLayerEl === "function" ? getLayerEl(payload) : getLayerEl;
    const layout = getLayout?.();
    const boardRect = getBoardRect?.();
    const tiles = getTiles?.();

    if (!layerEl || !layout || !Array.isArray(tiles)) return;
    if (!useBoardSpace && !boardRect) return;

    const { containerWidth, size, center } = layout;
    const scale = useBoardSpace
      ? 1
      : containerWidth
        ? boardRect.width / containerWidth
        : 1;
    const offsetLeft = useBoardSpace ? 0 : boardRect.left;
    const offsetTop = useBoardSpace ? 0 : boardRect.top;
    const { nodeRenderById, edgeRenderById } = buildRenderMaps(tiles);
    const tuning = {
      ...PLACE_PIECE_DEFAULT_TUNING,
      ...(payload?.tuning ?? {})
    };

    const piece = `${payload.pieceType === "road" ? "road" : "node"}:${payload.id}`;
    const createTimeline = (elements) => createPlacementTimeline(elements, piece, payload.pieceType, onCommit);
    const color = getPlayerColor?.(payload.playerId) ?? "red";
    const dropPx = size * tuning.dropDistance * scale;

    if (payload.pieceType === "settlement") {
      const placement = resolveNodePlacement({
        nodeId: payload.id,
        nodeRenderById,
        size,
        center
      });
      if (!placement) return;

      const pieceSize = size * PIECE_SCALE * scale;
      const x = offsetLeft + placement.x * scale;
      const y = offsetTop + placement.y * scale;
      const startYOffset = getPlacementStartYOffset({
        payload,
        layerEl,
        finalElementTop: y - pieceSize * PIECE_OFFSET_Y,
        elementSize: pieceSize,
        dropPx
      });

      const pieceEl = createBuildingEl("settlement", {
        size: pieceSize,
        x,
        y,
        color,
        themeId
      });
      const shadowEl = createRing({
        size: pieceSize * tuning.shadowSizeSettlement,
        x,
        y,
        gradient: SHADOW_GRADIENT,
        zIndex: 999
      });
      const dustEl = createRing({
        size: pieceSize * tuning.dustSizeSettlement,
        x,
        y,
        gradient: DUST_GRADIENT,
        zIndex: 1000
      });

      layerEl.appendChild(shadowEl);
      layerEl.appendChild(dustEl);
      layerEl.appendChild(pieceEl);

      runNodePlacementAnimation({
        pieceEl,
        shadowEl,
        dustEl,
        tuning,
        startYOffset,
        emitCue,
        cueName: "build:settlement",
        createTimeline
      });
      return;
    }

    if (payload.pieceType === "city") {
      const placement = resolveNodePlacement({
        nodeId: payload.id, nodeRenderById, size, center
      });
      if (!placement) return;

      const pieceSize = size * PIECE_SCALE * scale;
      const x = offsetLeft + placement.x * scale;
      const y = offsetTop + placement.y * scale;
      const isRemoteCityUpgrade = shouldUseCityUpgradeReplacementAnimation({
        viewerPlayerId: getViewerPlayerId?.(),
        actorPlayerId: payload.playerId
      });
      const building = { size: pieceSize, x, y, color, themeId };
      const settlementEl = createBuildingEl("settlement", building);
      const cityEl = createBuildingEl("city", building);
      const shadowEl = createRing({
        size: pieceSize * tuning.shadowSizeSettlement,
        x, y: y + pieceSize * 0.18, gradient: SHADOW_GRADIENT, zIndex: 999
      });
      const glowEl = createRing({
        size: pieceSize * 2,
        x, y: y - pieceSize * 0.12, gradient: CITY_GLOW, zIndex: 1000
      });

      layerEl.appendChild(shadowEl);
      layerEl.appendChild(glowEl);
      layerEl.appendChild(settlementEl);
      layerEl.appendChild(cityEl);
      runCityUpgradeAnimation({
        settlementEl, cityEl, shadowEl, glowEl, tuning,
        isObserver: isRemoteCityUpgrade,
        liftPx: size * tuning.upgradeLiftDistance * scale,
        emitCue, createTimeline
      });
      return;
    }

    if (payload.pieceType === "road") {
      const placement = resolveEdgePlacement({
        edgeId: payload.id,
        edgeRenderById,
        size,
        center
      });
      if (!placement) return;

      const roadSize = size * scale;
      const x = offsetLeft + placement.tileX * scale;
      const y = offsetTop + placement.tileY * scale;
      const dustX = offsetLeft + placement.dustX * scale;
      const dustY = offsetTop + placement.dustY * scale;
      const startYOffset = getPlacementStartYOffset({
        payload,
        layerEl,
        finalElementTop: y,
        elementSize: roadSize,
        dropPx
      });

      const roadWrapperEl = createRoadWrapper({
        size: roadSize,
        x,
        y
      });
      const roadInnerEl = createRoadInner({
        size: roadSize,
        transform: getEdgeTransform(
          placement.direction,
          roadSize
        ),
        color,
        themeId
      });
      const shadowEl = createRing({
        size: roadSize * tuning.shadowSizeRoad,
        x: dustX,
        y: dustY,
        gradient: SHADOW_GRADIENT,
        zIndex: 999
      });
      const dustEl = createRing({
        size: roadSize * tuning.dustSizeRoad,
        x: dustX,
        y: dustY,
        gradient: DUST_GRADIENT,
        zIndex: 1000
      });

      roadWrapperEl.appendChild(roadInnerEl);
      layerEl.appendChild(shadowEl);
      layerEl.appendChild(dustEl);
      layerEl.appendChild(roadWrapperEl);

      gsap.set(roadWrapperEl, { y: startYOffset, scale: 1.03, opacity: 0 });
      gsap.set(shadowEl, { scale: tuning.shadowScaleFrom, opacity: 0 });
      gsap.set(dustEl, { scale: tuning.dustScaleFrom, opacity: 0 });

      createTimeline([roadWrapperEl, roadInnerEl, dustEl, shadowEl])
        .to(roadWrapperEl, {
          y: 0,
          opacity: 1,
          duration: tuning.dropDuration,
          ease: tuning.easeDrop
        })
        .to(shadowEl, {
          scale: tuning.shadowScaleTo,
          opacity: tuning.shadowOpacity,
          duration: tuning.dropDuration,
          ease: tuning.shadowEase
        }, "<")
        .add(() => emitCue?.("build:road"))
        .fromTo(
          dustEl,
          { scale: tuning.dustScaleFrom, opacity: tuning.dustOpacity },
          {
            scale: tuning.dustScaleTo,
            opacity: 0,
            duration: tuning.dustDuration,
            ease: tuning.easeDust
          },
          "<"
        )
        .to(shadowEl, {
          opacity: 0,
          duration: tuning.shadowFadeOutDuration,
          ease: "power1.out"
        }, "<")
        .to(roadWrapperEl, {
          scaleX: tuning.roadSquishScaleX,
          scaleY: tuning.roadSquishScaleY,
          duration: tuning.squishDuration,
          ease: tuning.easeSquish
        }, "<")
        .to(roadWrapperEl, {
          scaleX: 1,
          scaleY: 1,
          duration: tuning.settleDuration,
          ease: tuning.easeSettleRoad
        })
        .to(roadWrapperEl, {
          opacity: 1,
          duration: tuning.postHoldDuration,
          ease: "none"
        });
    }
  };

  run.cancelAll = cancelAll;
  return run;
}
