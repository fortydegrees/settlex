"use client";

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { createPiecePlacementRunner } from "../../game/effects/placePiece";
import {
  PLACE_PIECE_DEFAULT_TUNING,
  getPlacementEffectDuration
} from "../../game/effects/placePieceDefaults";
import { DEFAULT_THEME_ID } from "../../theme/themes";
import { getBoardLayout } from "../../game/board/boardLayout";
import { isDocumentHidden } from "../../../../lib/client/visibility";
import useWindowSize from "../../../../lib/client/useWindowSize";
import { HOME_DEMO_BOARD_PRESET } from "./homeDemoPreset";
import {
  createHomeDemoEventProgress,
  createPausableTimeoutScheduler
} from "./homeDemoPlayback";
import {
  HOME_DEMO_CONFIG,
  HOME_DEMO_SCENES,
  HOME_DEMO_PLAYER_COLORS,
  applyHomeDemoEvent,
  createHomeDemoPieceState,
  getHomeDemoReducedMotionPieceState,
  prepareHomeDemoEventState
} from "./homeDemoSequence";

const HOME_DEMO_PLACE_PIECE_TUNING = Object.freeze({
  ...PLACE_PIECE_DEFAULT_TUNING,
  dropDistance: 0.75,
  dropDuration: 0.28,
  settleDuration: 0.16,
  postHoldDuration: 0.05,
  dustDuration: 0.24,
  shadowFadeOutDuration: 0.08,
  easeDrop: "power2.in",
  easeSettle: "back.out(1.45)",
  easeSettleRoad: "back.out(1.35)"
});
const useBrowserLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;

function useReducedMotion() {
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return undefined;
    }

    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(query.matches);
    update();
    query.addEventListener?.("change", update);
    return () => query.removeEventListener?.("change", update);
  }, []);

  return reducedMotion;
}

function getHomeDemoPlacementTuning(event) {
  return event?.setupPhase ? HOME_DEMO_PLACE_PIECE_TUNING : null;
}

function getHomeDemoPlacementDurationMs(event) {
  return Math.ceil(
    getPlacementEffectDuration(
      getHomeDemoPlacementTuning(event) ?? PLACE_PIECE_DEFAULT_TUNING
    ) * 1000
  );
}

function getPayloadForEvent(event) {
  const tuning = getHomeDemoPlacementTuning(event);
  return {
    pieceType:
      event.type === "place-road"
        ? "road"
        : event.type === "place-city"
          ? "city"
          : "settlement",
    id: "edgeId" in event.target ? event.target.edgeId : event.target.nodeId,
    playerId: event.playerId,
    ...(tuning ? { tuning } : {})
  };
}

export function HomeDemoEffectBridge({
  placementLayerRef,
  placementRoadLayerRef,
  reservedHeight,
  centerYOffset = 0,
  onPieceStateChange,
  themeId = DEFAULT_THEME_ID
}) {
  const { width, height, isMeasured } = useWindowSize();
  const reducedMotion = useReducedMotion();
  const cycleIndexRef = useRef(0);
  const currentLayoutRef = useRef(null);
  const settleActivePlacementsRef = useRef(null);

  const resolveLayout = useCallback(() => {
    if (!isMeasured || !width || !height) return null;
    const layout = getBoardLayout({
      width,
      height,
      reservedUiHeight: reservedHeight
    });
    return {
      ...layout,
      center: [layout.center[0], layout.center[1] + centerYOffset]
    };
  }, [centerYOffset, height, isMeasured, reservedHeight, width]);

  useBrowserLayoutEffect(() => {
    currentLayoutRef.current = resolveLayout;
  }, [resolveLayout]);

  const runPlacement = useMemo(
    () =>
      createPiecePlacementRunner({
        getLayerEl: (payload) =>
          payload?.pieceType === "road"
            ? placementRoadLayerRef.current
            : placementLayerRef.current,
        getLayout: () => currentLayoutRef.current?.(),
        getTiles: () => HOME_DEMO_BOARD_PRESET.tiles,
        getPlayerColor: (playerId) =>
          HOME_DEMO_PLAYER_COLORS[playerId] ?? "red",
        // The visitor is a spectator. Both players get the city upgrade lift.
        getViewerPlayerId: () => null,
        emitCue: () => {},
        useBoardSpace: true,
        themeId
      }),
    [
      placementLayerRef,
      placementRoadLayerRef,
      themeId
    ]
  );

  useBrowserLayoutEffect(() => {
    settleActivePlacementsRef.current?.();
  }, [centerYOffset, height, reservedHeight, width]);

  useEffect(() => {
    if (reducedMotion) {
      onPieceStateChange(getHomeDemoReducedMotionPieceState());
      return undefined;
    }
    if (!isMeasured) return undefined;

    let cancelled = false;
    const scheduler = createPausableTimeoutScheduler({
      initiallyPaused: isDocumentHidden()
    });
    const progress = createHomeDemoEventProgress((event) => {
      onPieceStateChange((current) => applyHomeDemoEvent(current, event));
    });
    const settleActivePlacements = () => {
      progress.settleStarted();
      runPlacement.cancelAll?.();
    };
    settleActivePlacementsRef.current = settleActivePlacements;

    const handleVisibilityChange = () => {
      if (isDocumentHidden()) {
        scheduler.pause();
        settleActivePlacements();
        return;
      }

      scheduler.resume();
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    const queueTimeout = (fn, delayMs) =>
      scheduler.schedule(() => {
        if (!cancelled && !isDocumentHidden()) fn();
      }, delayMs);

    const runCycle = () => {
      progress.beginScene();
      const cycleIndex = cycleIndexRef.current;
      const scene = HOME_DEMO_SCENES[cycleIndex % HOME_DEMO_SCENES.length];
      cycleIndexRef.current += 1;
      onPieceStateChange(createHomeDemoPieceState(scene.initialPieces));

      scene.events.forEach((event) => {
        const { atMs } = event;
        const placementDurationMs = getHomeDemoPlacementDurationMs(event);
        queueTimeout(() => {
          if (event.type === "place-city") {
            flushSync(() => {
              onPieceStateChange((current) =>
                prepareHomeDemoEventState(current, event)
              );
            });
          }
          progress.start(event);
          runPlacement(getPayloadForEvent(event));
        }, atMs);

        queueTimeout(() => {
          progress.commit(event);
        }, atMs + Math.max(0, placementDurationMs - HOME_DEMO_CONFIG.commitLeadMs));
      });

      queueTimeout(() => {
        onPieceStateChange((current) => ({ ...current, fading: true }));
      }, scene.durationMs - HOME_DEMO_CONFIG.fadeMs);
      queueTimeout(runCycle, scene.durationMs);
    };

    runCycle();

    return () => {
      cancelled = true;
      settleActivePlacementsRef.current = null;
      scheduler.clear();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      runPlacement.cancelAll?.();
    };
  }, [isMeasured, onPieceStateChange, reducedMotion, runPlacement]);

  return null;
}
