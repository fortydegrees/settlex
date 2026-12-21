import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useEffectListener, useEffectQueue } from "bgio-effects/react";
import { bindGameFeedback, createGamePresentation, syncGameVisibility } from "./gamePresentation";
import { isDocumentHidden } from "../../../../lib/client/visibility";
import { createEffectBus } from "./EffectBus";
import { createAudioManager } from "./AudioManager";
import { createHapticManager } from "./HapticManager";
import { registerEffects } from "./registry";
import { EffectLayer } from "./EffectLayer";
import { createTurnStartCueGate, DEFAULT_TURN_START_STATE, getTurnStartCueDecision } from "./turnStartCue";
import { buildDiceRollTimeline } from "./diceRollTimeline";
import { createRollDistribution } from "./rollDistribution";
import { playGameStartTransition } from "./gameStartTransition.js";
import { createPlacementTransition } from "./placementTransition";
import { useMatchOpening } from "../../matches/room/MatchOpeningProvider";
import { revealBoard } from "./revealBoard";
import { createFinishCue, revealWinner } from "./gameFinishTransition";
import { isWinningAction, presentDevCardStart } from "./winningCard";
import { getActionLogRows, getStealResult } from "../feed/animatedGameLog.js";
import { resolveAwardCue } from "./awardCue";
import { getBuildPayment } from "./buildPayment";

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
  onWinningCard,
  gameStartMatchID = null,
  presentRollDistribution,
  preloadSounds = false
}) {
  const localBus = useMemo(() => createEffectBus(), []);
  const bus = providedBus ?? localBus;
  const localLayerRef = useRef(null);
  const layerRef = effectLayerRef ?? localLayerRef;
  const presentation = useMemo(() => createGamePresentation({
    emitCue: (name, details) => bus.emit({ type: "cue", payload: { name, ...details } })
  }), [bus]);
  const distribution = useMemo(() => createRollDistribution({ bus, presentation }), [bus, presentation]);
  const placement = useMemo(() => createPlacementTransition({
    boardRef, emitCue: presentation.emitCue
  }), [boardRef, presentation]);
  useEffect(() => placement.reset, [gameStartMatchID, placement]);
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
  const muted = audioSettings?.muted ?? false;
  const audio = useMemo(
    () => createAudioManager({ bus, soundOverrides }),
    [bus, soundOverrides]
  );
  // Muting must keep the existing unlock and decoded sounds. Apply it before
  // the opening transition or any other effects can request a clip.
  useLayoutEffect(() => audio.setMuted(muted), [audio, muted]);
  const haptics = useMemo(() => createHapticManager({ bus }), [bus]);
  const turnStartRef = useRef({ ...DEFAULT_TURN_START_STATE });
  const gameOverCueRef = useRef(null);
  const gameStartCueRef = useRef(null);
  const opening = useMatchOpening();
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

  useEffect(() => registerEffects({ bus, effects: handlers }), [bus, handlers]);

  // readyUp can change all gameplay handlers in the middle of the wave.
  useEffect(() => {
    let stopReveal;
    const cleanup = registerEffects({ bus, effects: {
      gameOpening: () => { stopReveal = revealBoard(boardRef?.current); },
      gameFinish: event => revealWinner(boardRef?.current, event, gameOverCueRef.current, layerRef.current),
    } });
    return () => { cleanup(); stopReveal?.(); };
  }, [bus, boardRef, layerRef]);

  useEffect(() => {
    if (!gameStartMatchID || gameStartCueRef.current?.matchID === gameStartMatchID) return;
    if (playerID == null || gameOverState || !["preGame", "placement"].includes(phase)) {
      opening?.skip(gameStartMatchID);
    }
    const played = playGameStartTransition({
      matchID: gameStartMatchID,
      audio,
      bus,
      opening,
      onStart: turnStartGate.hold,
      onComplete: turnStartGate.release,
    });
    gameStartCueRef.current = { matchID: gameStartMatchID, played };
  }, [audio, bus, gameStartMatchID, turnStartGate, opening, playerID, phase, gameOverState]);

  useEffect(() => bindGameFeedback(audio, haptics), [audio, haptics]);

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
    if (!preloadSounds || muted) return undefined;

    const preload = () => audio.preload();
    if (typeof window.requestIdleCallback === "function") {
      const idleCallbackId = window.requestIdleCallback(preload, {
        timeout: 2000
      });
      return () => window.cancelIdleCallback?.(idleCallbackId);
    }

    const timeoutId = window.setTimeout(preload, 1500);
    return () => window.clearTimeout(timeoutId);
  }, [audio, muted, preloadSounds]);

  useEffectListener(
    "distributeCardsFromTile",
    (payload, props) => {
      const actionType = Array.isArray(payload) ? "build:settlement" : "roll";
      const { payoutIds } = getActionLogRows(props?.G?.gameLog, actionType) ?? {};
      const releaseRows = payoutIds?.length ? () => onReleaseLogRows?.(payoutIds) : undefined;
      if (actionType === "build:settlement") {
        bus.emit({ type: "resource:distribution", payload, onComplete: releaseRows });
      } else if (presentRollDistribution) {
        presentRollDistribution({ payload, bus, releaseRows });
      } else {
        distribution.present(payload, releaseRows);
      }
    },
    [bus, distribution, onReleaseLogRows, presentRollDistribution]
  );

  useEffectListener(
    "roll",
    (dice, props) => {
      placement.cancel();
      const logRows = !isDocumentHidden() && getActionLogRows(props?.G?.gameLog, "roll");
      const resultIds = logRows && animateDiceResult ? [logRows.actionId] : [];
      if (logRows) {
        onHoldLogRows?.([
          ...resultIds,
          ...(hasCardDistribution(props) ? logRows.payoutIds : [])
        ]);
      }
      const plan = audio.planCue("dice:roll");
      const timeline = buildDiceRollTimeline({ plan });
      distribution.beginRoll(plan?.totalDurationMs ?? timeline.totalDurationMs);
      bus.emit({ type: "cue", payload: { name: "dice:roll", plan } });
      bus.emit({
        type: "dice:roll:timeline",
        onComplete: resultIds.length ? () => onReleaseLogRows?.(resultIds) : undefined,
        payload: { dice, timeline }
      });
    },
    [animateDiceResult, audio, bus, distribution, onHoldLogRows, onReleaseLogRows, placement]
  );

  const payForBuild = useCallback((payload, props) => {
    const payment = getBuildPayment(props?.G, playerID, payload);
    if (payment) bus.emit({ type: "build:payment", payload: payment, effectId: payment.id });
  }, [bus, playerID]);

  useEffectListener(
    "placePiece",
    (payload, props) => {
      if (!payload) return;
      if (payload.initialPlacement) audio.prepareCue("placement:complete");
      if (payload.pieceType === "settlement" && payload.initialPlacement &&
          !isDocumentHidden() && hasCardDistribution(props)) {
        const logRows = getActionLogRows(props?.G?.gameLog, "build:settlement");
        if (logRows) onHoldLogRows?.(logRows.payoutIds);
      }
      bus.emit({
        type: "build:place",
        payload,
        onCommit: placement.onPlace(payload, props),
        effectId: `build:${payload.pieceType}:${payload.id}`
      });
    },
    [audio, bus, onHoldLogRows, placement],
    // Piece placement holds the previous hand until the piece settles.
    // Spend at that handoff so the paid cards leave their original slots.
    payForBuild,
    [payForBuild]
  );

  useEffectListener(
    "buyDevCardReveal",
    (payload, props) => {
      if (!payload) return;
      payForBuild(payload, props);
      bus.emit({
        type: "devcard:reveal", payload, effectId: props?.G?.gameLogSeq,
        isDuel: props?.G?.core?.players?.length === 2,
        onComplete: isWinningAction(payload, props) ? onWinningCard?.(payload) : undefined,
      });
    },
    [bus, payForBuild, onWinningCard]
  );

  useEffectListener(
    "robberSteal",
    (payload, props) => {
      if (!payload) return;
      const result = getStealResult(props?.G?.gameLog, payload, playerID);
      const ids = result && !isDocumentHidden() ? [result.actionId] : [];
      if (ids.length) onHoldLogRows?.(ids);
      bus.emit({
        type: "resource:robber-steal",
        payload,
        visibleResource: result?.visibleResource,
        onComplete: ids.length ? () => onReleaseLogRows?.(ids) : undefined,
        effectId: payload.effectId
      });
    },
    [bus, onHoldLogRows, onReleaseLogRows, playerID]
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
    (payload, props) => {
      if (!payload) return;
      // The winning knight presents its award and sound together on arrival.
      if (payload.awardType === "largestArmy" && onWinningCard && isWinningAction(payload, props)) return;
      if (payload.awardType !== "largestArmy") {
        bus.emit({
          type: "award:claim",
          payload,
          effectId: payload.effectId
        });
      }
      playAwardCue(payload);
    },
    [bus, playAwardCue, onWinningCard]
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
    (payload, props) => {
      if (!payload) return;
      presentDevCardStart(bus, payload, props, onWinningCard);
    },
    [bus, onWinningCard]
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
      gameStartPlayed: gameStartCueRef.current?.played ?? false,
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
    if (!gameOverState) {
      gameOverCueRef.current = null;
      return;
    }
    if (gameOverCueRef.current) return;
    placement.cancel();
    // Decode this viewer's sound during placement. The winner reveal starts it.
    gameOverCueRef.current = createFinishCue({ bus, isWinner });
    audio.prepareCue(gameOverCueRef.current.name);
  }, [audio, bus, gameOverState, isWinner, placement]);

  return <EffectLayer ref={layerRef} />;
}
