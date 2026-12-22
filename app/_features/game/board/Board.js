import { Targets as DuelTargets } from "../mobile-duel/DuelPlacement";
import React, { useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback } from "react";
import { getRobberStealTargets } from "@settlehex/game-core";
import { LazyDialog } from "../../../ui/LazyDialog";

import { Tile } from "./Tile";
import { Node } from "./Node";
import { ActionNode } from "./ActionNode";
import { Edge } from "./Edge";
import { getPortOwnerColor, Port } from "./Port";
import { BoardUnderlay } from "./BoardUnderlay";
import { BoardPortChannels } from "./BoardPortChannels";
import "./Board.css";
import {
  useLatestPropsOnEffect,
  useEffectListener,
  useEffectState
} from "bgio-effects/react";
import { TileTypes } from "../../theme/gameAssets";
import { buildRenderMaps } from "./renderMaps";
import { ReplayAnalysisOverlay } from "./ReplayAnalysisOverlay";
import { buildPlayerViewMap } from "../model/playerView";
import {
  getRobberPlacementPresentationState,
  resolveRobberPlacementMotionMode
} from "./robberPlacementMotion";
import { usePendingMove } from "../model/usePendingMove";
import { shouldSuppressBuildActions } from "./passiveBuildMode";
import { isDocumentHidden } from "../../../../lib/client/visibility";
import { getBuildPickupPieceType } from "../hud/playerAction";
import {
  getBoardInteractionState,
  getExplicitBuildableRoads,
  getMainBuildableNodes,
  getPassiveBuildTargets
} from "./boardBuildInteraction";
import {
  buildLandRobberPreviewTiles,
  buildMagneticBuildTargets,
  buildMagneticRobberTargets,
  getRobberMoveArgs,
  getValidRobberTiles
} from "./boardPreviewTargets";

let robberPlacementPreviewModulePromise = null;
const loadRobberPlacementPreviewModule = () => {
  if (!robberPlacementPreviewModulePromise) {
    robberPlacementPreviewModulePromise = import("./RobberPlacementPreview");
  }

  return robberPlacementPreviewModulePromise;
};

let buildPlacementPreviewModulePromise = null;
const loadBuildPlacementPreviewModule = () => {
  if (!buildPlacementPreviewModulePromise) {
    buildPlacementPreviewModulePromise = import("./BuildPlacementPreview");
  }

  return buildPlacementPreviewModulePromise;
};

const loadBoardPreviewModules = () =>
  Promise.all([
    loadRobberPlacementPreviewModule(),
    loadBuildPlacementPreviewModule()
  ]);

const RobberPlacementPreview = React.lazy(() =>
  loadRobberPlacementPreviewModule().then((module) => ({
    default: module.RobberPlacementPreview,
  }))
);

const BuildPlacementPreview = React.lazy(() =>
  loadBuildPlacementPreviewModule().then((module) => ({
    default: module.BuildPlacementPreview,
  }))
);

const RobberVictimDialog = React.lazy(() => import("../dialogs/RobberVictimDialog"));

//this is our board that simply renders the gameState
/*
render all tiles
render nodes (buildings)
render edges (roads)
buildActions
    place robber
    place road
    place settlement
    upgrade settlement
robber (and merchant etc)
*/

//TODO: allow user to hover/click nodes/edges to build (if their turn and is possible)
export function CatanBoard({
  mobileDuel,
  playerAction,
  placementFrame,
  landingPieces,
  pieceHandoff,
  liveFrame,
  setPlayerAction,
  buildPickup,
  setBuildPickup,
  robberPlacementMotionMode,
  onRobberLanded,
  viewport,
  boardLayout,
  themeId,
  isMobile,
  isReplay,
  playerID,
  ctx: presentedCtx,
  G: presentedG,
  moves,
  isActive,
  playerColorMap,
  playerNames,
  boardRef,
  effectsBus,
  placementLayerRef,
  placementRoadLayerRef,
  // Replays only: SettleGraph's read of the shown position (ReplayAnalysisOverlay).
  replayAnalysisOverlay = null,
}) {

  //surely gotta be state...
  const buildings = [];
  const actions = [];
  const placed = new Map();
  // Retire the moving copy in the same paint as the static piece, even
  // when a second placement has already started.
  useLayoutEffect(() => pieceHandoff?.commit(placed));
  useLayoutEffect(() => () => pieceHandoff?.clear(), [pieceHandoff]);

  const latestEffectProps = useLatestPropsOnEffect("distributeCardsFromTile");
  const inputFrame = isReplay ? { G: presentedG, ctx: presentedCtx } : placementFrame ?? latestEffectProps;
  const { G, ctx } = inputFrame;
  const paintedG = isReplay ? presentedG : latestEffectProps.G;

  //from https://github.com/blunket/camelot/blob/master/src/Board.jsx
  // let isMyTurn = this.props.playerID === this.props.ctx.currentPlayer;
  // let amISpectating = this.props.playerID !== "0" && this.props.playerID !== "1";

  //TODO: sort out state/memos/effects for rendering efficiency
  const [hoveredNode, setHoveredNode] = useState(null);
  const [hoveredTiles, setHoveredTiles] = useState([]);
  const [flashingTiles, setFlashingTiles] = useState([]);
  const [blockedFlashingTiles, setBlockedFlashingTiles] = useState([]);
  const [robberTiles, setRobberTiles] = useState([]);
  const [hoveredRobberTarget, setHoveredRobberTarget] = useState(null);
  const [robberTargetElementsByTileId, setRobberTargetElementsByTileId] = useState(
    {}
  );
  const [buildTargetElementsById, setBuildTargetElementsById] = useState({});
  const [buildPickupPresentation, setBuildPickupPresentation] = useState({
    targetId: null,
    showTargetPreview: false
  });
  const { isPending: buildPending, begin: beginBuild } = usePendingMove(
    inputFrame._stateID ?? G.core
  );
  const [pendingCityPreviewId, setPendingCityPreviewId] = useState(null);
  const [pendingRobberPlacement, setPendingRobberPlacement] = useState(null);
  // Tile whose landing sound is waiting on the dragged robber coming to rest.
  const awaitingRobberLandingTileIdRef = useRef(null);
  const [robberChoiceTileId, setRobberChoiceTileId] = useState(null);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [hasCoarsePointer, setHasCoarsePointer] = useState(false);

  const liveCtx = liveFrame?.ctx;
  const staleStage = liveCtx && (liveCtx.turn !== ctx.turn ||
    liveCtx.currentPlayer !== ctx.currentPlayer ||
    liveCtx.activePlayers?.[playerID] !== ctx.activePlayers?.[playerID]);
  const disconnected = liveFrame?.isMultiplayer && liveFrame.isConnected === false;
  const boardReadOnly = isReplay || disconnected || staleStage ||
    Boolean(ctx.gameover || liveCtx?.gameover || G.core?.gameOver);
  const {
    playerStage,
    isCurrentPlayerPerspective,
    isInteractiveStageOwner,
    isWatchingRobberPlacement,
    isPlacementSettlementStage,
    isPlacementRoadStage
  } = useMemo(
    () => getBoardInteractionState({ ctx, playerID, readOnly: boardReadOnly }),
    [ctx, playerID, boardReadOnly]
  );
  const mainBuildableNodes = useMemo(() => {
    return getMainBuildableNodes({
      G,
      ctx,
      playerID,
      playerAction,
      isCurrentPlayerPerspective
    });
  }, [G, ctx, playerAction, playerID, isCurrentPlayerPerspective]);

  const divRef = useRef(null); //ref for whole page (to get x/y for card holders)
  const flashTimeoutsRef = useRef(new Set());
  const { width, isMeasured } = viewport;
  const { containerWidth, containerHeight, center, size } = boardLayout;
  const [boardCenterX, boardCenterY] = center;
  const { nodeRenderById, edgeRenderById } = useMemo(
    () => buildRenderMaps(G.tiles),
    [G.tiles]
  );
  const playerViewMap = useMemo(
    () => buildPlayerViewMap(G.core, playerColorMap),
    [G.core, playerColorMap]
  );
  const currentPlayerView = playerViewMap[ctx.currentPlayer];
  const explicitBuildPieceType = getBuildPickupPieceType(playerAction);
  const activeBuildPickupPieceType = buildPickup?.pieceType ?? null;
  const isBuildPickupActive =
    !mobileDuel &&
    isInteractiveStageOwner &&
    ctx.phase === "main" &&
    G.core?.phase === "normal" &&
    activeBuildPickupPieceType != null &&
    activeBuildPickupPieceType === explicitBuildPieceType;
  const isRobberPlacementActive =
    isInteractiveStageOwner && playerStage === "moveRobber";
  const robberVictims = isRobberPlacementActive && robberChoiceTileId != null
    ? getRobberStealTargets(G.core, G.coreTopology, robberChoiceTileId, playerID)
    : [];
  const robberChoiceOpen = robberVictims.length > 1;
  useEffect(() => {
    if (!robberChoiceOpen && robberChoiceTileId != null) setRobberChoiceTileId(null);
  }, [robberChoiceOpen, robberChoiceTileId]);
  const activeBuildPresentationTargetId = buildPickupPresentation.showTargetPreview
    ? buildPickupPresentation.targetId
    : null;
  const resolvedRobberPlacementMotionMode = useMemo(
    () =>
      resolveRobberPlacementMotionMode({
        requestedMode: robberPlacementMotionMode,
        prefersReducedMotion,
        hasCoarsePointer
      }),
    [robberPlacementMotionMode, prefersReducedMotion, hasCoarsePointer]
  );

  const [placePiecePayload, isPlacePieceActive] = useEffectState("placePiece");
  const suppressBuildActions = Boolean(mobileDuel) || shouldSuppressBuildActions({
    commitPending: buildPending,
    placementEffectActive: isPlacePieceActive,
    followUpPlacement: isPlacementSettlementStage || isPlacementRoadStage || playerStage === "roadBuilding"
  });
  const activeCityPlacementId =
    isPlacePieceActive && placePiecePayload?.pieceType === "city"
      ? Number(placePiecePayload.id)
      : null;

  const robberPlacementPresentation = getRobberPlacementPresentationState({
    isPlacementActive: isRobberPlacementActive,
    pendingPlacement: pendingRobberPlacement,
    authoritativeTileId: G.core?.robberTileId
  });

  useEffect(() => {
    if (robberPlacementPresentation.handoffComplete) {
      setPendingRobberPlacement(null);
    }
  }, [robberPlacementPresentation.handoffComplete]);

  useEffect(() => {
    if (isBuildPickupActive) {
      return;
    }

    setBuildPickupPresentation((currentPresentation) =>
      currentPresentation.targetId == null && !currentPresentation.showTargetPreview
        ? currentPresentation
        : { targetId: null, showTargetPreview: false }
    );
  }, [isBuildPickupActive]);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }

    const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const coarsePointerQuery = window.matchMedia("(pointer: coarse)");
    const updateMotionPreferences = () => {
      setPrefersReducedMotion(reducedMotionQuery.matches);
      setHasCoarsePointer(coarsePointerQuery.matches);
    };
    const subscribe = (query, handler) => {
      if (typeof query.addEventListener === "function") {
        query.addEventListener("change", handler);
        return () => query.removeEventListener("change", handler);
      }
      if (typeof query.addListener === "function") {
        query.addListener(handler);
        return () => query.removeListener(handler);
      }
      return () => {};
    };

    updateMotionPreferences();
    const unsubscribeReducedMotion = subscribe(
      reducedMotionQuery,
      updateMotionPreferences
    );
    const unsubscribeCoarsePointer = subscribe(
      coarsePointerQuery,
      updateMotionPreferences
    );

    return () => {
      unsubscribeReducedMotion();
      unsubscribeCoarsePointer();
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") {
      return undefined;
    }

    let cancelled = false;
    const preloadBoardPreviewModules = () => {
      if (cancelled) {
        return;
      }

      void loadBoardPreviewModules().catch(() => {});
    };

    if (typeof window.requestIdleCallback === "function") {
      const idleCallbackId = window.requestIdleCallback(
        preloadBoardPreviewModules,
        { timeout: 1500 }
      );

      return () => {
        cancelled = true;
        if (typeof window.cancelIdleCallback === "function") {
          window.cancelIdleCallback(idleCallbackId);
        }
      };
    }

    const timeoutId = window.setTimeout(preloadBoardPreviewModules, 1200);

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
    };
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") {
      return undefined;
    }

    const previousBodyCursor = document.body.style.cursor;
    const previousDocumentCursor = document.documentElement.style.cursor;
    if (isRobberPlacementActive || isBuildPickupActive) {
      document.body.style.cursor = "grabbing";
      document.documentElement.style.cursor = "grabbing";
    }

    return () => {
      document.body.style.cursor = previousBodyCursor;
      document.documentElement.style.cursor = previousDocumentCursor;
    };
  }, [isBuildPickupActive, isRobberPlacementActive]);

  //only render actionNodes if it's player's turn.
  //then have functions for canBuildSettlement etc
  //take in player object (which includes number of cards, number of roads left etc)
  //returns edge or node IDs

  //so there's like two states:
  //when player is explicitly placing a road (e.g. has pressed button, only show possible road locations)
  //hovering

  //so basically every node and edge needs to have hoveredNode or w/e
  //and we render it from here if it's in hovered/FlashingTiles..

  //probably only render it if phase == "main"
  // if (isInteractiveStageOwner && ctx.phase === "main"){
  //   //before we do calculation check that user has resources/roads left
  //   if (canPlaceRoad(player)){
  //     calculateRoadPlacements(player, board)
  //   }
  // }

  const {
    passiveBuildEnabled,
    passiveBuildableEdges,
    passiveSettlementNodes,
    passiveCityNodes
  } = useMemo(
    () =>
      getPassiveBuildTargets({
        G,
        ctx,
        playerID: isCurrentPlayerPerspective ? playerID : null,
        playerAction
      }),
    [G, ctx, playerAction, playerID, isCurrentPlayerPerspective]
  );

  const passiveCityNodeSet = useMemo(
    () => new Set(passiveCityNodes),
    [passiveCityNodes]
  );

  const buildableRoads = useMemo(
    () =>
      getExplicitBuildableRoads({
        G,
        ctx,
        playerID,
        playerAction,
        isCurrentPlayerPerspective
      }),
    [G, ctx, playerAction, playerID, isCurrentPlayerPerspective]
  );

  const handleBuildCommit = (cityNodeId = null) => {
    if (!beginBuild()) return false;
    // Keep a hovered preview through confirmation. A direct tap keeps the
    // original settlement visible until the upgrade animation takes over.
    const hasPreview = cityNodeId != null &&
      (hoveredNode === cityNodeId || activeBuildPresentationTargetId === cityNodeId);
    setPendingCityPreviewId(hasPreview ? cityNodeId : null);
    setBuildPickup(null);
    return true;
  };

  const clearBoardFlashTimeouts = useCallback(() => {
    flashTimeoutsRef.current.forEach((timeoutId) => window.clearTimeout(timeoutId));
    flashTimeoutsRef.current.clear();
  }, []);

  const scheduleBoardFlashClear = useCallback((callback, delayMs) => {
    const timeoutId = window.setTimeout(() => {
      flashTimeoutsRef.current.delete(timeoutId);
      callback();
    }, delayMs);
    flashTimeoutsRef.current.add(timeoutId);
  }, []);

  useEffect(() => clearBoardFlashTimeouts, [clearBoardFlashTimeouts]);

  const flashBlockedTiles = useCallback((tileIds) => {
    if (isDocumentHidden() || !tileIds?.length) return;
    setBlockedFlashingTiles(tileIds);
    scheduleBoardFlashClear(() => setBlockedFlashingTiles([]), 1300);
  }, [scheduleBoardFlashClear]);

  const flashPayingTiles = useCallback((tileIds) => {
    if (isDocumentHidden() || !tileIds?.length) return;
    setFlashingTiles(tileIds);
    scheduleBoardFlashClear(() => setFlashingTiles([]), 800);
  }, [scheduleBoardFlashClear]);

  useEffect(() => effectsBus?.on("resource:blocked", ({ payload }) => flashBlockedTiles(payload)),
    [effectsBus, flashBlockedTiles]);

  useEffect(() => effectsBus?.on("cue", ({ payload }) => {
    if (payload?.name === "resource:pop:start") flashPayingTiles(payload.producingTileIds);
  }), [effectsBus, flashPayingTiles]);

  useEffectListener(
    "distributeCardsFromTile",
    (payload) => {
      // Replays have no effects bus. Live flashes follow the pop and blocked cues.
      if (effectsBus) return;
      const cards = Array.isArray(payload) ? payload : payload.cards || [];
      flashBlockedTiles(payload.blockedTileIds);
      flashPayingTiles(cards.map(card => card.tileId));
    },
    [effectsBus, flashBlockedTiles, flashPayingTiles]
  );

  // Keep robberBlocked listener for standalone blocked scenarios (no distributions)
  useEffectListener(
    "robberBlocked",
    (blockedTileIds) => {
      // Only handle if not already handled by distributeCardsFromTile
      if (blockedFlashingTiles.length === 0) flashBlockedTiles(blockedTileIds);
    },
    [blockedFlashingTiles, flashBlockedTiles]
  );

  //for displaying actionNodes based on stage the player is in (e.g. moving robber)
  //NOT for building road, as this is not a stage
  useEffect(() => {
    if (pendingRobberPlacement != null) {
      setRobberTiles((prev) => (prev.length ? [] : prev));
      return;
    }

    if (isRobberPlacementActive) {
      setRobberTiles(getValidRobberTiles(G));
      return;
    }

    // Guard identities so the every-move reset does not re-render the board.
    setRobberTiles((prev) => (prev.length ? [] : prev));
    setHoveredRobberTarget((prev) => (prev == null ? prev : null));
    setRobberTargetElementsByTileId((prev) =>
      Object.keys(prev).length ? {} : prev
    );
  }, [isRobberPlacementActive, pendingRobberPlacement, G]);

  useEffect(() => {
    if (isBuildPickupActive) {
      return;
    }

    setBuildTargetElementsById({});
  }, [isBuildPickupActive]);

  useEffect(() => {
    if (resolvedRobberPlacementMotionMode !== "playful") {
      setHoveredRobberTarget(null);
    }
  }, [resolvedRobberPlacementMotionMode]);

  useEffect(() => {
    if (isPlacementSettlementStage) {
      if (hoveredNode) {
        const newHoveredTiles = [];
        for (const tile of G.tiles) {
          if (Object.values(tile.tile.nodes).includes(parseInt(hoveredNode))) {
            newHoveredTiles.push(tile.tile.id);
          }
        }
        setHoveredTiles(newHoveredTiles);
      } else {
        setHoveredTiles((prev) => (prev.length ? [] : prev));
      }
      return;
    }
    setHoveredTiles((prev) => (prev.length ? [] : prev));
  }, [hoveredNode, G.tiles, isPlacementSettlementStage]);

  const handleRobberTargetHoverChange = useCallback((payload) => {
    if (!payload?.element?.getBoundingClientRect) {
      setHoveredRobberTarget(null);
      return;
    }

    const rect = payload.element.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;

    if (!Number.isFinite(centerX) || !Number.isFinite(centerY)) {
      setHoveredRobberTarget(null);
      return;
    }

    setHoveredRobberTarget({
      tileId: payload.tileId,
      centerX,
      centerY
    });
  }, []);

  const handleRobberPlace = useCallback(
    (tileId, victimId) => {
      if (!isRobberPlacementActive) return;
      const victims = getRobberStealTargets(G.core, G.coreTopology, tileId, playerID);
      const args = getRobberMoveArgs(tileId, victims, victimId);
      if (!args) {
        setRobberChoiceTileId(tileId);
        return;
      }
      setRobberChoiceTileId(null);
      if (resolvedRobberPlacementMotionMode === "playful") {
        setPendingRobberPlacement({ tileId, settled: false });
        awaitingRobberLandingTileIdRef.current = tileId;
      }
      moves.moveRobber(...args);
      // Minimal motion has no settle animation: the robber is down on click.
      if (resolvedRobberPlacementMotionMode !== "playful") {
        onRobberLanded?.(tileId);
      }
    },
    [G.core, G.coreTopology, isRobberPlacementActive, moves, onRobberLanded, playerID, resolvedRobberPlacementMotionMode]
  );

  const handleRobberPreviewSettled = useCallback((tileId) => {
    if (
      awaitingRobberLandingTileIdRef.current != null &&
      String(awaitingRobberLandingTileIdRef.current) === String(tileId)
    ) {
      awaitingRobberLandingTileIdRef.current = null;
      onRobberLanded?.(tileId);
    }
    setPendingRobberPlacement((currentPlacement) => {
      if (
        currentPlacement == null ||
        String(currentPlacement.tileId) !== String(tileId) ||
        currentPlacement.settled
      ) {
        return currentPlacement;
      }

      return { ...currentPlacement, settled: true };
    });
  }, [onRobberLanded]);

  const handleRobberTargetRegister = useCallback(({ tileId, element }) => {
    setRobberTargetElementsByTileId((currentTargets) => {
      const currentElement = currentTargets[tileId] ?? null;
      const nextElement = element ?? null;

      if (currentElement === nextElement) {
        return currentTargets;
      }

      if (!nextElement) {
        if (!(tileId in currentTargets)) {
          return currentTargets;
        }

        const nextTargets = { ...currentTargets };
        delete nextTargets[tileId];
        return nextTargets;
      }

      return {
        ...currentTargets,
        [tileId]: nextElement
      };
    });
  }, []);

  const handleBuildTargetRegister = useCallback(
    ({ targetId, element, rotationDegrees = 0 }) => {
      const normalizedTargetId = String(targetId);
      setBuildTargetElementsById((currentTargets) => {
        const currentEntry = currentTargets[normalizedTargetId] ?? null;
        const nextElement = element ?? null;
        const nextRotation = rotationDegrees ?? 0;

        if (
          currentEntry?.element === nextElement &&
          currentEntry?.rotationDegrees === nextRotation
        ) {
          return currentTargets;
        }

        if (!nextElement) {
          if (!(normalizedTargetId in currentTargets)) {
            return currentTargets;
          }

          const nextTargets = { ...currentTargets };
          delete nextTargets[normalizedTargetId];
          return nextTargets;
        }

        return {
          ...currentTargets,
          [normalizedTargetId]: {
            element: nextElement,
            rotationDegrees: nextRotation
          }
        };
      });
    },
    []
  );

  const magneticRobberTargets = useMemo(
    () =>
      buildMagneticRobberTargets({
        robberTiles,
        robberTargetElementsByTileId
      }),
    [robberTiles, robberTargetElementsByTileId]
  );
  const landRobberPreviewTiles = useMemo(
    () =>
      buildLandRobberPreviewTiles({
        tiles: G.tiles,
        size,
        boardCenterX,
        boardCenterY
      }),
    [G.tiles, size, boardCenterX, boardCenterY]
  );

  const magneticBuildTargets = useMemo(
    () =>
      buildMagneticBuildTargets({
        isBuildPickupActive,
        activeBuildPickupPieceType,
        buildTargetElementsById,
        buildableRoads,
        mainBuildableNodes
      }),
    [
      activeBuildPickupPieceType,
      buildTargetElementsById,
      buildableRoads,
      isBuildPickupActive,
      mainBuildableNodes
    ]
  );

  if (!size) {
    return null;
  }

  //get all tiles
  const tiles = G.tiles.map(({ coordinate, type, tile }) => {
    //hack. CLEAN
    if (type == TileTypes.LAND) {
      return (
        <Tile
          key={tile.id}
          id={tile.id}
          absolute
          coordinate={coordinate}
          size={size}
          resource={tile.resource}
          number={tile.number}
          boardCenter={center}
          isNodeHovered={hoveredTiles.includes(tile.id)}
          hasNodeHover={hoveredTiles.length > 0}
          isFlashing={flashingTiles.includes(tile.id)}
          isBlockedFlashing={blockedFlashingTiles.includes(tile.id)}
          hasRobber={
            tile.id == G.core?.robberTileId &&
            String(tile.id) !==
              String(robberPlacementPresentation.hiddenStaticTileId)
          }
          showOriginRobber={
            isRobberPlacementActive && tile.id == G.core?.robberTileId
          }
          robberPending={isWatchingRobberPlacement && tile.id == G.core?.robberTileId}
          canPlaceRobber={!mobileDuel && robberTiles && robberTiles.includes(tile.id)}
          showRobberHoverGhost={resolvedRobberPlacementMotionMode === "minimal"}
          onRobberTargetHoverChange={handleRobberTargetHoverChange}
          onRobberTargetRegister={handleRobberTargetRegister}
          onPlaceRobber={handleRobberPlace}
          moves={moves}
          themeId={themeId}
        />
      );
    } else if (type == TileTypes.PORT) {
      return (
        <Port
          key={tile.id}
          boardCenter={center}
          size={size}
          coordinate={coordinate}
          tile={tile}
          ownerColor={getPortOwnerColor(tile, paintedG.core?.buildingsByNodeId, playerViewMap)}
          animateClaims={!boardReadOnly && !prefersReducedMotion}
          themeId={themeId}
        />
      );
    }
  });

  Object.entries(paintedG.core?.buildingsByNodeId ?? {}).forEach(
    ([nodeId, building]) => {
      const numericNodeId = Number(nodeId);
      const renderNode = nodeRenderById[String(nodeId)];
      const owner = playerViewMap[building.ownerId];
      const piece = `node:${nodeId}`;
      if (!renderNode || !owner || landingPieces?.has(piece)) {
        return;
      }
      const isCityUpgradeHover =
        playerAction === "placeCity" && hoveredNode === numericNodeId;
      const isPassiveCityUpgradeHover =
        passiveCityNodeSet.has(hoveredNode) && hoveredNode === numericNodeId;
      const keepCityPreview = building.type === "settlement" &&
        buildPending && pendingCityPreviewId === numericNodeId;
      if (
        building.type === "settlement" &&
        (isCityUpgradeHover || isPassiveCityUpgradeHover)
      ) {
        return;
      }
      if (building.type === "city" && activeCityPlacementId === numericNodeId) {
        return;
      }

      placed.set(piece, building.type);
      buildings.push(
        <Node
          key={nodeId}
          nodeId={numericNodeId}
          ownerId={building.ownerId}
          tileId={renderNode.tileId}
          center={center}
          size={size}
          coordinate={renderNode.tile_coordinate}
          direction={renderNode.direction}
          buildingType={keepCityPreview ? "city" : building.type}
          flashing={keepCityPreview}
          buildingColor={owner.color}
          themeId={themeId}
        />
      );
    }
  );

  Object.entries(paintedG.core?.roadsByEdgeId ?? {}).forEach(([edgeId, ownerId]) => {
    const renderEdge = edgeRenderById[edgeId];
    const owner = playerViewMap[ownerId];
    const piece = `road:${edgeId}`;
    if (!renderEdge || !owner || landingPieces?.has(piece)) {
      return;
    }

    placed.set(piece, "road");
    buildings.push(
      <Edge
        key={edgeId}
        id={edgeId}
        ownerId={ownerId}
        center={center}
        size={size}
        coordinate={renderEdge.tile_coordinate}
        direction={renderEdge.direction}
        color={owner.color}
        viewportWidth={width}
        themeId={themeId}
      />
    );
  });

  //TODO: i think we need to just render nodes.
  //as in, right now we render all nodes and just hide it if it's not actionable
  //we only need to do this if it's the player's turn
  
  {
    !suppressBuildActions &&
      (() => {
        const showPlacementNodes = isPlacementSettlementStage;
        const showMainNodes =
          isInteractiveStageOwner &&
          (playerAction === "placeSettlement" || playerAction === "placeCity");
        const nodeActionIds = showPlacementNodes ? G.valids.nodes : mainBuildableNodes;
        const nodeActionType = showPlacementNodes
          ? "settlement"
          : playerAction === "placeCity"
            ? "city"
            : "settlement";

        if (!showPlacementNodes && !showMainNodes) {
          return null;
        }

        nodeActionIds.forEach((nodeId) => {
          const renderNode = nodeRenderById[String(nodeId)];
          if (!renderNode) {
            return;
          }
          if (nodeActionType === "city" && activeCityPlacementId === nodeId) {
            return;
          }

          actions.push(
            <ActionNode
              key={nodeId}
              nodeId={nodeId}
              center={center}
              size={size}
              coordinate={renderNode.tile_coordinate}
              direction={renderNode.direction}
              buildingType={nodeActionType}
              buildingColor={currentPlayerView?.color ?? "red"}
              flashing={isInteractiveStageOwner}
              onClick={() => {
                if (!handleBuildCommit(nodeActionType === "city" ? nodeId : null)) return;
                if (nodeActionType === "city") {
                  moves.placeCity(nodeId);
                } else {
                  moves.placeSettlement(nodeId);
                }
                setHoveredNode(null);
                setHoveredTiles([]);
                setPlayerAction(null);
              }}
              setHoveredNode={setHoveredNode}
              hoveredNode={hoveredNode}
              registerBuildTarget={
                showMainNodes ? handleBuildTargetRegister : null
              }
              showRegisteredHoverPreview={
                activeBuildPresentationTargetId === nodeId
              }
              themeId={themeId}
            />
          );
        });
        return null;
      })();
  }

  //editable edges e.g placing road during initial placement
  {
    !suppressBuildActions &&
    isPlacementRoadStage &&
      G.valids.edges.map((edgeId, x) => {
        const renderEdge = edgeRenderById[edgeId];
        if (!renderEdge) {
          return null;
        }

        actions.push(
          <Edge
            key={edgeId}
            id={edgeId}
            center={center}
            size={size}
            coordinate={renderEdge.tile_coordinate}
            direction={renderEdge.direction}
            color={currentPlayerView?.color ?? "red"}
            viewportWidth={width}
            placing
            initialPlacement
            moves={moves}
            setHoveredNode={setHoveredNode}
            setPlayerAction={setPlayerAction}
            hoveredNode={hoveredNode}
            onPlaceCommitted={handleBuildCommit}
            themeId={themeId}
          />
        );
        return null;
      });
  }

  {
    !suppressBuildActions &&
      passiveBuildEnabled &&
      passiveBuildableEdges.map((edgeId) => {
        const renderEdge = edgeRenderById[edgeId];
        if (!renderEdge) {
          return null;
        }
        actions.push(
          <Edge
            key={`passive-road-${edgeId}`}
            id={edgeId}
            center={center}
            size={size}
            coordinate={renderEdge.tile_coordinate}
            direction={renderEdge.direction}
            color={currentPlayerView?.color ?? "red"}
            viewportWidth={width}
            hoverable
            moves={moves}
            setHoveredNode={setHoveredNode}
            hoveredNode={hoveredNode}
            onPlaceCommitted={handleBuildCommit}
            themeId={themeId}
          />
        );
        return null;
      });
  }

  {
    !suppressBuildActions &&
      passiveBuildEnabled &&
      passiveSettlementNodes.map((nodeId) => {
        const renderNode = nodeRenderById[String(nodeId)];
        if (!renderNode) {
          return null;
        }
        actions.push(
          <ActionNode
            key={`passive-settlement-${nodeId}`}
            nodeId={nodeId}
            center={center}
            size={size}
            coordinate={renderNode.tile_coordinate}
            direction={renderNode.direction}
            buildingType="settlement"
            buildingColor={currentPlayerView?.color ?? "red"}
            onClick={() => {
              if (!handleBuildCommit()) return;
              moves.placeSettlement(nodeId);
              setHoveredNode(null);
              setHoveredTiles([]);
            }}
            setHoveredNode={setHoveredNode}
            hoveredNode={hoveredNode}
            showIdleCircle={false}
            themeId={themeId}
          />
        );
        return null;
      });
  }

  {
    !suppressBuildActions &&
      passiveBuildEnabled &&
      passiveCityNodes.map((nodeId) => {
        const renderNode = nodeRenderById[String(nodeId)];
        if (!renderNode || activeCityPlacementId === nodeId) {
          return null;
        }
        actions.push(
          <ActionNode
            key={`passive-city-${nodeId}`}
            nodeId={nodeId}
            center={center}
            size={size}
            coordinate={renderNode.tile_coordinate}
            direction={renderNode.direction}
            buildingType="city"
            buildingColor={currentPlayerView?.color ?? "red"}
            onClick={() => {
              if (!handleBuildCommit(nodeId)) return;
              moves.placeCity(nodeId);
              setHoveredNode(null);
              setHoveredTiles([]);
            }}
            setHoveredNode={setHoveredNode}
            hoveredNode={hoveredNode}
            showIdleCircle={false}
            themeId={themeId}
          />
        );
        return null;
      });
  }

  if (!suppressBuildActions) {
    buildableRoads.map((edgeId, x) => {
      const renderEdge = edgeRenderById[edgeId];
      if (!renderEdge) {
        return null;
      }
      actions.push(
        <Edge
          key={`buildable-${edgeId}`}
          id={edgeId}
          center={center}
          size={size}
          coordinate={renderEdge.tile_coordinate}
          direction={renderEdge.direction}
          color={currentPlayerView?.color ?? "red"}
          viewportWidth={width}
          placing
          initialPlacement={false}
          roadBuilding={playerAction === "roadBuilding"}
          moves={moves}
          setHoveredNode={setHoveredNode}
          setPlayerAction={setPlayerAction}
          hoveredNode={hoveredNode}
          registerBuildTarget={
            playerAction === "placeRoad" ? handleBuildTargetRegister : null
          }
          showRegisteredHoverPreview={
            activeBuildPresentationTargetId === edgeId
          }
          onPlaceCommitted={handleBuildCommit}
          themeId={themeId}
        />
      );
      return null;
    });
  }

  const setBoardRefs = (node) => {
    divRef.current = node;
    if (!boardRef) return;
    if (typeof boardRef === "function") {
      boardRef(node);
    } else {
      boardRef.current = node;
    }
  };

  return (
    <div
      ref={setBoardRefs}
      data-live-port-tint={boardReadOnly ? undefined : ""}
      data-window-size-measured={isMeasured ? "true" : "false"}
      data-placement-preview={isBuildPickupActive || robberPlacementPresentation.previewActive ? "active" : "idle"}
      style={{ visibility: isMeasured ? "visible" : "hidden" }}
    >
      {" "}
      <div className="relative h-screen w-screen">
        <BoardUnderlay center={center} size={size} themeId={themeId} />
        <BoardPortChannels
          tiles={G.tiles}
          buildingsByNodeId={paintedG.core?.buildingsByNodeId}
          playerViewMap={playerViewMap}
          center={center}
          size={size}
          width={containerWidth}
          height={containerHeight}
        />
        {tiles}
        <div
          ref={placementRoadLayerRef}
          className="absolute inset-0 pointer-events-none z-0"
        />
        <div
          ref={placementLayerRef}
          className="absolute inset-0 pointer-events-none z-30"
        />
        {robberPlacementPresentation.previewActive || isBuildPickupActive ? (
          <React.Suspense fallback={null}>
            {resolvedRobberPlacementMotionMode === "playful" &&
            robberPlacementPresentation.previewActive ? (
              <RobberPlacementPreview
                active
                hoveredTarget={hoveredRobberTarget}
                magneticTargets={magneticRobberTargets}
                landTileCenters={landRobberPreviewTiles}
                boardTileSize={size}
                committedTargetTileId={pendingRobberPlacement?.tileId ?? null}
                onCommittedTargetSettled={handleRobberPreviewSettled}
                themeId={themeId}
                size={size / 1.5}
              />
            ) : null}
            {isBuildPickupActive ? (
              <BuildPlacementPreview
                active
                pieceType={activeBuildPickupPieceType}
                pieceColor={currentPlayerView?.color ?? "red"}
                originRect={buildPickup?.originRect ?? null}
                startedAtMs={buildPickup?.startedAtMs ?? null}
                launchDelayMs={buildPickup?.launchDelayMs ?? 0}
                magneticTargets={magneticBuildTargets}
                landTileCenters={landRobberPreviewTiles}
                boardTileSize={size}
                themeId={themeId}
                size={size}
                prefersReducedMotion={prefersReducedMotion}
                hasCoarsePointer={hasCoarsePointer}
                onPresentationChange={setBuildPickupPresentation}
              />
            ) : null}
          </React.Suspense>
        ) : null}

        {buildings}
        {actions}
        {mobileDuel && isInteractiveStageOwner && (
          <DuelTargets
            duel={mobileDuel} playerID={playerID} buildPickup={buildPickup}
            robberTiles={robberTiles} onPlaceRobber={handleRobberPlace}
            nodes={isPlacementSettlementStage ? G.valids.nodes : mainBuildableNodes}
            edges={isPlacementRoadStage ? G.valids.edges : buildableRoads}
            nodeRenderById={nodeRenderById} edgeRenderById={edgeRenderById}
            center={center} size={size} color={currentPlayerView?.color} themeId={themeId}
          />
        )}
        {isReplay && replayAnalysisOverlay ? (
          <ReplayAnalysisOverlay
            overlay={replayAnalysisOverlay}
            tiles={G.tiles}
            nodeRenderById={nodeRenderById}
            center={center}
            size={size}
          />
        ) : null}
        <LazyDialog
          component={RobberVictimDialog}
          open={robberChoiceOpen}
          victims={robberVictims}
          playerNames={playerNames}
          onChoose={(victimId) => handleRobberPlace(robberChoiceTileId, victimId)}
          onCancel={() => setRobberChoiceTileId(null)}
        />

        {/* <Robber
          center={center}
          size={size}
          coordinate={G.robber_coordinate}
        />  */}
      </div>
    </div>
  );
}

export const MemoizedCatanBoard = React.memo(CatanBoard);
MemoizedCatanBoard.displayName = "MemoizedCatanBoard";

// export const CatanBoardWithEffects = EffectsBoardWrapper(CatanBoard, {
//   // Wait until all effects have finished before updating state.
//   updateStateAfterEffects: true,
// });
