import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useEffectListener, useEffectQueue } from "bgio-effects/react";
import { createGamePresentation, syncGameVisibility } from "./gamePresentation";
import { isDocumentHidden } from "../../../../lib/client/visibility";
import { createEffectBus } from "./EffectBus";
import { createAudioManager } from "./AudioManager";
import { createHapticManager } from "./HapticManager";
import { registerEffects } from "./registry";
import { EffectLayer } from "./EffectLayer";
import { createTurnStartCueGate, DEFAULT_TURN_START_STATE, getTurnStartCueDecision } from "./turnStartCue";
import { buildDiceRollTimeline } from "./diceRollTimeline";
import { playGameStartTransition } from "./gameStartTransition.js";
import { getActionLogRows } from "../feed/animatedGameLog.js";
import { resolveAwardCue } from "./awardCue";

const hasCardDistribution = (props) =>
  props?.plugins?.effects?.data?.queue?.some(({ type, payload }) =>
    type === "distributeCardsFromTile" &&
    (Array.isArray(payload) ? payload.length > 0 : payload?.cards?.length > 0)
  );

export function GameEffects({
  effects = {},
  effectsBus: providedBus = null,
  effectLayerRef,
  boardRef,
  currentPlayerId,
  playerID,
  phase,
  gameOverState,
  isWinner,
  audioSettings,
  soundOverrides,
  animateDiceResult = false,
  onHoldLogRows,
  onReleaseLogRows,
  gameStartMatchID = null,
  presentRollDistribution,
  preloadSounds = false
}) {
  const localBus = useMemo(() => createEffectBus(), []);
  const bus = providedBus ?? localBus;
  const localLayerRef = useRef(null);
  const layerRef = effectLayerRef ?? localLayerRef;
  const presentation = useMemo(() => createGamePresentation({
    emitCue: (name) => bus.emit({ type: "cue", payload: { name } })
  }), [bus]);
  const { clear, flush, size } = useEffectQueue();

  useLayoutEffect(() => {
    if (isDocumentHidden() && size > 0) {
      syncGameVisibility({ hidden: true, queue: { clear, flush }, presentation });
    }
  }, [clear, flush, size, presentation]);

  useEffect(() => {
    const sync = () => {
      syncGameVisibility({ hidden: isDocumentHidden(), queue: { clear, flush }, presentation });
      onReleaseLogRows?.(null);
    };
    document.addEventListener("visibilitychange", sync);
    return () => {
      document.removeEventListener("visibilitychange", sync);
      presentation.destroy();
    };
  }, [clear, flush, onReleaseLogRows, presentation]);
  const audio = useMemo(
    () => createAudioManager({ bus, settings: audioSettings, soundOverrides }),
    [audioSettings, bus, soundOverrides]
  );
  const haptics = useMemo(() => createHapticManager({ bus }), [bus]);
  const turnStartRef = useRef({ ...DEFAULT_TURN_START_STATE });
  const gameOverCueRef = useRef(false);
  const gameStartCueRef = useRef(false);
  const localTurnRef = useRef(false);
  const turnStartGate = useMemo(() => createTurnStartCueGate({
    emit: () => bus.emit({ type: "cue", payload: { name: "turn:start" } }),
    isRelevant: () => localTurnRef.current
  }), [bus]);

  useEffect(() => () => turnStartGate.destroy(), [turnStartGate]);

  const context = useMemo(
    () => ({
      bus,
      boardRef,
      layerRef,
      afterPaint: presentation.afterPaint,
      emitCue: presentation.emitCue
    }),
    [bus, boardRef, layerRef, presentation]
  );

  const handlers = useMemo(() => {
    const resolved = {};
    Object.entries(effects).forEach(([key, value]) => {
      const handler = typeof value === "function" ? value(context) : value;
      resolved[key] = typeof handler === "function"
        ? (event) => presentation.run(() => { handler(event); })
        : handler;
    });
    return resolved;
  }, [effects, context, presentation]);

  useEffect(() => {
    const cleanup = registerEffects({ bus, effects: handlers });
    return () => cleanup();
  }, [bus, handlers]);

  useEffect(() => {
    if (gameStartCueRef.current || !gameStartMatchID) return;
    gameStartCueRef.current = playGameStartTransition({
      matchID: gameStartMatchID,
      audio,
      bus,
      onStart: turnStartGate.hold,
      onComplete: turnStartGate.release,
    });
  }, [audio, bus, gameStartMatchID, turnStartGate]);

  useEffect(() => {
    const unlock = () => {
      audio.unlock();
      haptics.unlock();
    };
    const unlockOptions = { once: true, capture: true };
    window.addEventListener("pointerdown", unlock, unlockOptions);
    return () => window.removeEventListener("pointerdown", unlock, unlockOptions);
  }, [audio, haptics]);

  useEffect(() => {
    return () => haptics.destroy();
  }, [haptics]);

  useEffect(() => {
    return () => {
      audio.destroy();
      // Replacement cancels the opening jingle's completion callback. Release
      // its hold through the usual gap; the gate is already destroyed on exit.
      turnStartGate.release();
    };
  }, [audio, turnStartGate]);

  useEffect(() => {
    if (!preloadSounds) return undefined;

    const preload = () => audio.preload();
    if (typeof window.requestIdleCallback === "function") {
      const idleCallbackId = window.requestIdleCallback(preload, {
        timeout: 2000
      });
      return () => window.cancelIdleCallback?.(idleCallbackId);
    }

    const timeoutId = window.setTimeout(preload, 1500);
    return () => window.clearTimeout(timeoutId);
  }, [audio, preloadSounds]);

  useEffectListener(
    "distributeCardsFromTile",
    (payload, props) => {
      const actionType = Array.isArray(payload) ? "build:settlement" : "roll";
      const { payoutIds } = getActionLogRows(props?.G?.gameLog, actionType) ?? {};
      const releaseRows = payoutIds?.length ? () => onReleaseLogRows?.(payoutIds) : undefined;
      if (presentRollDistribution && actionType === "roll") {
        presentRollDistribution({ payload, bus, releaseRows });
        return;
      }
      bus.emit({ type: "resource:distribution", payload, onComplete: releaseRows });
      // The roll hit a paying number but the robber blocked the tile --
      // pairs with the board's blocked-tile flash.
      if (payload?.blockedTileIds?.length) {
        bus.emit({ type: "cue", payload: { name: "resource:blocked" } });
      }
    },
    [bus, onReleaseLogRows, presentRollDistribution]
  );

  useEffectListener(
    "roll",
    (dice, props) => {
      const logRows = !isDocumentHidden() && getActionLogRows(props?.G?.gameLog, "roll");
      const resultIds = logRows && animateDiceResult ? [logRows.actionId] : [];
      if (logRows) {
        onHoldLogRows?.([
          ...resultIds,
          ...(hasCardDistribution(props) ? logRows.payoutIds : [])
        ]);
      }
      const plan = audio.planCue("dice:roll");
      bus.emit({ type: "cue", payload: { name: "dice:roll", plan } });
      bus.emit({
        type: "dice:roll:timeline",
        onComplete: resultIds.length ? () => onReleaseLogRows?.(resultIds) : undefined,
        payload: {
          dice,
          timeline: buildDiceRollTimeline({ plan })
        }
      });
    },
    [animateDiceResult, audio, bus, onHoldLogRows, onReleaseLogRows]
  );

  useEffectListener(
    "placePiece",
    (payload, props) => {
      if (!payload) return;
      if (payload.pieceType === "settlement" && payload.initialPlacement &&
          !isDocumentHidden() && hasCardDistribution(props)) {
        const logRows = getActionLogRows(props?.G?.gameLog, "build:settlement");
        if (logRows) onHoldLogRows?.(logRows.payoutIds);
      }
      bus.emit({
        type: "build:place",
        payload,
        effectId: `build:${payload.pieceType}:${payload.id}`
      });
    },
    [bus, onHoldLogRows]
  );

  useEffectListener(
    "buyDevCardReveal",
    (payload) => {
      if (!payload) return;
      bus.emit({ type: "devcard:reveal", payload });
    },
    [bus]
  );

  useEffectListener(
    "robberSteal",
    (payload) => {
      if (!payload) return;
      bus.emit({
        type: "resource:robber-steal",
        payload,
        effectId: payload.effectId
      });
    },
    [bus]
  );

  useEffectListener(
    "robberMove",
    (payload) => {
      if (!payload) return;
      bus.emit({
        type: "robber:move",
        payload,
        effectId: payload.effectId
      });
    },
    [bus]
  );

  const playAwardCue = useCallback((payload) => {
    if (!payload) return;
    const cueName = resolveAwardCue({ ...payload, viewerPlayerId: playerID });
    if (cueName) bus.emit({ type: "cue", payload: { name: cueName } });
  }, [bus, playerID]);

  useEffectListener(
    "awardClaimed",
    (payload) => {
      if (!payload) return;
      // The visual runner highlights roads, so largest-army claims are
      // sound-only: they carry no meaningful road set.
      if (payload.awardType !== "largestArmy") {
        bus.emit({
          type: "award:claim",
          payload,
          effectId: payload.effectId
        });
      }
      playAwardCue(payload);
    },
    [bus, playAwardCue]
  );

  useEffectListener("awardLost", playAwardCue, [playAwardCue]);

  useEffectListener(
    "maritimeTrade",
    (payload) => {
      if (!payload) return;
      bus.emit({
        type: "resource:maritime-trade",
        payload,
        effectId: payload.effectId
      });
    },
    [bus]
  );

  useEffectListener(
    "discardResources",
    (payload) => {
      if (!payload) return;
      bus.emit({
        type: "resource:discard",
        payload,
        effectId: payload.effectId
      });
    },
    [bus]
  );

  useEffectListener(
    "devCardPlayStarted",
    (payload) => {
      if (!payload) return;
      bus.emit({
        type: "devcard:play:start",
        payload,
        effectId: payload.effectId
      });
    },
    [bus]
  );

  useEffectListener(
    "devCardPlayResolved",
    (payload, props) => {
      if (!payload) return;
      const { cardType } = payload;
      const logRows = !isDocumentHidden() && (cardType === "yearOfPlenty" || cardType === "monopoly")
        ? getActionLogRows(props?.G?.gameLog, "dev:play", cardType)
        : null;
      const payoutIds = logRows?.payoutIds;
      if (payoutIds?.length) onHoldLogRows?.(payoutIds);
      bus.emit({
        type: "devcard:play:resolve",
        payload,
        onComplete: payoutIds?.length ? () => onReleaseLogRows?.(payoutIds) : undefined,
        effectId: payload.effectId
      });
    },
    [bus, onHoldLogRows, onReleaseLogRows]
  );

  useEffect(() => {
    localTurnRef.current =
      currentPlayerId != null && playerID != null &&
      String(currentPlayerId) === String(playerID) &&
      phase !== "preGame" && !gameOverState;
    const prev = turnStartRef.current;
    const decision = getTurnStartCueDecision({
      currentPlayerId,
      playerID,
      phase,
      gameStartPlayed: gameStartCueRef.current,
      prevState: prev
    });
    turnStartRef.current = decision.nextState;
    if (decision.play) {
      turnStartGate.request();
    }
    // turn:end mirrors turn:start at the hand-off: fires however the local
    // turn ended (button, shortcut, or timeout), never into game over.
    const handedOff =
      prev.initialized &&
      prev.phase !== "preGame" &&
      phase !== "preGame" &&
      prev.currentPlayerId != null &&
      String(prev.currentPlayerId) === String(playerID) &&
      currentPlayerId != null &&
      String(currentPlayerId) !== String(playerID) &&
      !gameOverState;
    if (handedOff) {
      bus.emit({ type: "cue", payload: { name: "turn:end" } });
    }
  }, [bus, currentPlayerId, gameOverState, playerID, phase, turnStartGate]);

  useEffect(() => {
    const hasGameOver = Boolean(gameOverState);
    if (!hasGameOver) {
      gameOverCueRef.current = false;
      return;
    }
    if (gameOverCueRef.current) return;
    const cueName = isWinner ? "game:win" : "game:lose";
    bus.emit({ type: "cue", payload: { name: cueName } });
    gameOverCueRef.current = true;
  }, [bus, gameOverState, isWinner]);

  return <EffectLayer ref={layerRef} />;
}
