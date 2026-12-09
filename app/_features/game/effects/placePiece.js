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
import { PLACE_PIECE_DEFAULT_TUNING } from "./placePieceDefaults";
import { getBackgroundImageWithFallback } from "../../theme/themes";
import { getPieceSvgFile } from "../../theme/pieceAssets.js";

const PIECE_SCALE = 0.8;
const PIECE_OFFSET_X = 0.5;
const PIECE_OFFSET_Y = 0.63;

const SHADOW_GRADIENT =
  "radial-gradient(50% 50% at 50% 50%, rgba(0,0,0,0.4) 0%, rgba(0,0,0,0.18) 45%, rgba(0,0,0,0) 70%)";

const DUST_GRADIENT =
  "radial-gradient(50% 50% at 50% 50%, rgba(255,255,255,0.85) 0%, rgba(255,255,255,0.35) 40%, rgba(255,255,255,0) 70%)";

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

function createSettlementEl({ size, x, y, color, themeId }) {
  const pieceFile = getPieceSvgFile("settlement", color);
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

function createCityEl({ size, x, y, color, themeId }) {
  const pieceFile = getPieceSvgFile("city", color);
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
  dustEl,
  tuning,
  liftPx,
  dropPx,
  emitCue,
  createTimeline
}) {
  gsap.set(settlementEl, { y: 0, scale: 1, opacity: 1 });
  gsap.set(cityEl, { y: -dropPx, scale: 1.04, opacity: 0 });
  gsap.set(shadowEl, { scale: tuning.shadowScaleFrom, opacity: 0 });
  gsap.set(dustEl, { scale: tuning.dustScaleFrom, opacity: 0 });

  createTimeline([settlementEl, cityEl, dustEl, shadowEl])
    .to(settlementEl, {
      y: -liftPx,
      scale: tuning.upgradeLiftScale,
      opacity: 0,
      duration: tuning.upgradeLiftDuration,
      ease: "power2.out"
    })
    .to(cityEl, {
      y: 0,
      opacity: 1,
      duration: tuning.dropDuration,
      ease: tuning.easeDrop
    }, `-=${tuning.upgradeCityDropOverlap}`)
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
    .add(() => emitCue?.("build:city"))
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
      cityEl,
      {
        scaleX: tuning.squishScaleX,
        scaleY: tuning.squishScaleY,
        duration: tuning.squishDuration,
        ease: tuning.easeSquish
      },
      "<"
    )
    .to(cityEl, {
      scaleX: 1,
      scaleY: 1,
      duration: tuning.settleDuration,
      ease: tuning.easeSettle
    })
    .to(cityEl, {
      opacity: 1,
      duration: tuning.postHoldDuration,
      ease: "none"
    });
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
  emitCue,
  useBoardSpace = false,
  playWhileHidden = false,
  themeId
} = {}) {
  const activeEffects = new Set();
  const createPlacementTimeline = (elements, piece) => {
    const effect = {
      elements,
      timeline: null
    };
    const cleanup = () => {
      if (!activeEffects.delete(effect)) return;
      removeElements(elements);
      onPieceLanding?.(piece, false);
    };

    effect.timeline = gsap.timeline({
      onComplete: cleanup,
      onInterrupt: cleanup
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

  const run = (payload) => {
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
    const createTimeline = (elements) => createPlacementTimeline(elements, piece);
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

      const pieceEl = createSettlementEl({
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
      const viewerPlayerId = getViewerPlayerId?.();
      const isRemoteCityUpgrade = shouldUseCityUpgradeReplacementAnimation({
        viewerPlayerId,
        actorPlayerId: payload.playerId
      });

      if (isRemoteCityUpgrade) {
        const settlementEl = createSettlementEl({
          size: pieceSize,
          x,
          y,
          color,
          themeId
        });
        const cityEl = createCityEl({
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
        layerEl.appendChild(settlementEl);
        layerEl.appendChild(cityEl);

        runCityUpgradeAnimation({
          settlementEl,
          cityEl,
          shadowEl,
          dustEl,
          tuning,
          liftPx: size * tuning.upgradeLiftDistance * scale,
          dropPx,
          emitCue,
          createTimeline
        });
        return;
      }

      const pieceEl = createCityEl({ size: pieceSize, x, y, color, themeId });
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
        cueName: "build:city",
        createTimeline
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
