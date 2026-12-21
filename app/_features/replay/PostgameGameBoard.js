"use client";

import {
  createElement as h,
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useState,
  useRef,
} from "react";
import { GameScreenWithEffects } from "../game/GameScreen";
import { readStoredThemeId } from "../theme/readStoredThemeId";
import { registerMatchUnloadWarning } from "../matches/room/matchUnloadWarning.js";
import { ReplayPanel } from "./components/ReplayPanel";
import {
  buildReplayChatMessages,
  getReplayKeyboardAction,
  getReplayEventIndexForFrame,
} from "./replayClientState";
import {
  buildReplayGameScreenProps,
  getReplayLogEntries,
  getReplayTranscript,
} from "./replayGameScreenProps";
import {
  createReplayActivationState,
  createReplaySessionState,
  getReplayPayloadStatusForIdentity,
  isReplayReadyForIdentity,
  replayActivationReducer,
  replaySessionReducer,
} from "./replaySessionState";
import {
  buildReplayTimeline,
  getNextTurnEventIndex,
  getPreviousTurnEventIndex,
} from "./replayTimeline";
import { usePostgameRatingResult } from "./usePostgameRatingResult";
import { usePostgameReplayPayload } from "./usePostgameReplayPayload";
import { useReplayKeyRepeat } from "./useReplayKeyRepeat";
import { deriveMatchStats } from "../../../lib/replays/deriveMatchStats";
import { getRevealedScores } from "./replayReview";
import { deriveProductionAnalysis } from "../../../lib/replays/deriveProductionAnalysis.js";
import {
  buildSettleGraphAnalysisView,
  indexSettleGraphAnalysis,
} from "./settleGraphAnalysisView";
import { PostgameReview } from "../game/dialogs/PostgameReview";
import { usePostgameNavigation } from "../game/dialogs/usePostgameNavigation";

const buildReplayMatchData = (participants = []) =>
  participants.map((participant) => ({
    id: participant.seatId,
    name: participant.usernameSnapshot,
    data: {
      participantType: participant.participantType,
      accountId: participant.accountId,
      botKey: participant.botKey,
      emoji: participant.avatarEmojiSnapshot,
      color: participant.avatarColorSnapshot,
    },
  }));

const postgameReplayReducer = (state, action) => {
  if (action.type === "startReplay") {
    const next = createReplaySessionState({
      eventCount: action.eventCount,
      isComplete: action.isComplete,
      perspectiveId: action.perspectiveId,
      startAtResult: action.startAtResult,
    });
    return {
      ...next,
      identityKey: action.identityKey,
      eventIndex: action.eventIndex ?? next.eventIndex,
    };
  }
  return replaySessionReducer(state, action);
};

export function PostgameGameBoard(props) {
  const {
    initialReplayPayload = null,
    initialPerspectivePlayerID = null,
    initialFrameIndex = 0,
    showReplayDiagnostics = false,
    showReplayAnalysis = false,
  } = props;
  const archivedMode = initialReplayPayload != null;
  const initialPayloadIdentityRef = useRef({
    payload: initialReplayPayload,
    version: 0,
  });
  if (initialPayloadIdentityRef.current.payload !== initialReplayPayload) {
    initialPayloadIdentityRef.current = {
      payload: initialReplayPayload,
      version: initialPayloadIdentityRef.current.version + 1,
    };
  }
  const bgioProps = archivedMode ? {} : props;
  const archivedMatchID =
    initialReplayPayload?.replay?.match?.bgioMatchId ??
    initialReplayPayload?.replay?.match?.replayId ??
    "unknown";
  const replayIdentityKey = archivedMode
    ? `archived:${archivedMatchID}:payload-${initialPayloadIdentityRef.current.version}`
    : `live:${bgioProps.matchID ?? "unknown"}`;
  const liveGameOver = Boolean(
    bgioProps.ctx?.gameover ?? bgioProps.G?.core?.gameOver
  );
  // Prepare the archive immediately, but reveal its controls on the same
  // beat as the result, after the live board finishes presenting the win.
  const [revealedFinish, setRevealedFinish] = useState(null);
  const onLiveResult = useCallback(() => setRevealedFinish(replayIdentityKey), [replayIdentityKey]);
  const previewFinish = liveGameOver && revealedFinish === replayIdentityKey;
  const livePlayerID = bgioProps.playerID;
  useEffect(() => registerMatchUnloadWarning(window, {
    playerID: livePlayerID,
    isGameOver: liveGameOver,
  }), [livePlayerID, liveGameOver]);

  const replayPayload = usePostgameReplayPayload({
    matchID: bgioProps.matchID,
    identityKey: replayIdentityKey,
    enabled: !archivedMode && liveGameOver,
    initialPayload: initialReplayPayload,
  });
  const {
    identityKey: hookPayloadIdentityKey,
    status: hookPayloadStatus,
    retry: retryReplayPayload,
  } = replayPayload;
  const payloadIdentityKey = initialReplayPayload
    ? replayIdentityKey
    : hookPayloadIdentityKey;
  const replayPayloadStatus = getReplayPayloadStatusForIdentity({
    identityKey: replayIdentityKey,
    payloadIdentityKey,
    payloadStatus: initialReplayPayload ? "ready" : hookPayloadStatus,
  });
  const hydratedPayload = initialReplayPayload ?? replayPayload.payload;
  const replay = hydratedPayload?.replay ?? null;
  const archiveRating = payloadIdentityKey === replayIdentityKey ? replay?.ratingResult : null;
  const liveRating = usePostgameRatingResult({
    matchID: bgioProps.matchID,
    enabled: !archivedMode && liveGameOver && bgioProps.isPublicMatchmaking && !archiveRating,
  });
  const ratingResult = archiveRating ?? liveRating;
  const isComplete = replay?.isComplete !== false;
  const safeFrames = useMemo(() => {
    const frames = hydratedPayload?.frames ?? [];
    if (frames.length > 0) return frames;
    if (!replay?.initialState) return [];
    return [{ index: 0, state: replay.initialState, logEntry: null }];
  }, [hydratedPayload?.frames, replay]);
  const timeline = useMemo(
    () =>
      buildReplayTimeline({
        frames: safeFrames,
        participants: replay?.participants ?? [],
        logOnly: replay?.metadata?.source === "colonist" && !showReplayDiagnostics,
      }),
    [replay?.participants, safeFrames, replay?.metadata?.source, showReplayDiagnostics]
  );
  // Prototype analysis: engine-priced dice luck and production. Dev surfaces
  // opt in; computed once per archive (about half a millisecond per roll).
  const productionAnalysis = useMemo(
    () => (showReplayAnalysis && safeFrames.length ? deriveProductionAnalysis({ frames: safeFrames, timeline }) : null),
    [showReplayAnalysis, safeFrames, timeline]
  );
  // Stored SettleGraph analysis (precomputed after archiving), shown as a
  // panel section and as marks on the existing board.
  const settleGraphAnalysisByFrame = useMemo(
    () => indexSettleGraphAnalysis(hydratedPayload?.analysis),
    [hydratedPayload?.analysis]
  );
  const hasSettleGraphAnalysis = settleGraphAnalysisByFrame.size > 0;
  const [settleGraphEnabled, setSettleGraphEnabled] = useState(showReplayAnalysis);
  const [settleGraphSelection, setSettleGraphSelection] = useState(null);
  const replayMatchData = useMemo(
    () => buildReplayMatchData(replay?.participants ?? []),
    [replay?.participants]
  );
  const archivedInitialEventIndex = getReplayEventIndexForFrame(initialFrameIndex, timeline.events);
  const [session, dispatch] = useReducer(
    postgameReplayReducer,
    {
      eventCount: timeline.events.length,
      isComplete,
      perspectiveId: archivedMode
        ? initialPerspectivePlayerID
        : bgioProps.playerID,
    },
    ({ eventCount, perspectiveId, isComplete }) => ({
      ...createReplaySessionState({ eventCount, perspectiveId, isComplete }),
      identityKey: archivedMode ? replayIdentityKey : null,
      eventIndex: archivedInitialEventIndex,
    })
  );
  const [activation, dispatchActivation] = useReducer(
    replayActivationReducer,
    { identityKey: replayIdentityKey, replayActive: archivedMode },
    createReplayActivationState
  );
  const sessionIdentityMatches = session.identityKey === replayIdentityKey;
  const displaySession = sessionIdentityMatches
    ? session
    : {
        ...createReplaySessionState({
          eventCount: timeline.events.length,
          isComplete,
          perspectiveId: archivedMode
            ? initialPerspectivePlayerID
            : bgioProps.playerID,
        }),
        identityKey: replayIdentityKey,
        eventIndex: archivedMode ? archivedInitialEventIndex : 0,
      };
  const replayTranscript = useMemo(() => getReplayTranscript(timeline), [timeline]);
  const activationReady =
    activation.identityKey === replayIdentityKey && activation.replayActive;
  const payloadReadyForIdentity =
    payloadIdentityKey === replayIdentityKey && replayPayloadStatus === "ready";
  const replayActive = isReplayReadyForIdentity({
    identityKey: replayIdentityKey,
    activation,
    sessionIdentityKey: session.identityKey,
    payloadIdentityKey,
    payloadStatus: replayPayloadStatus,
  });
  const seekReplayEvent = useCallback(
    (eventIndex) => dispatch({ type: "seek", eventIndex }),
    []
  );
  const previousEvent = useCallback(
    () => seekReplayEvent(displaySession.eventIndex - 1),
    [displaySession.eventIndex, seekReplayEvent]
  );
  const nextEvent = useCallback(
    () => seekReplayEvent(displaySession.eventIndex + 1),
    [displaySession.eventIndex, seekReplayEvent]
  );
  const previousTurn = useCallback(
    () =>
      seekReplayEvent(
        getPreviousTurnEventIndex(displaySession.eventIndex, timeline.turnStarts)
      ),
    [displaySession.eventIndex, seekReplayEvent, timeline.turnStarts]
  );
  const nextTurn = useCallback(
    () =>
      seekReplayEvent(
        getNextTurnEventIndex(
          displaySession.eventIndex,
          timeline.turnStarts,
          timeline.events.length - 1
        )
      ),
    [
      seekReplayEvent,
      displaySession.eventIndex,
      timeline.events.length,
      timeline.turnStarts,
    ]
  );
  const handleReplayLogEntrySelect = useCallback(
    (entryKey) => {
      const eventIndex = timeline.logEventIndexByKey[String(entryKey)];
      if (Number.isInteger(eventIndex)) seekReplayEvent(eventIndex);
    },
    [seekReplayEvent, timeline.logEventIndexByKey]
  );
  // Both charts use the exact same event targets. Derive once per complete
  // archive, independently of the cursor, perspective and dialog visibility.
  const review = useMemo(() => {
    if (!payloadReadyForIdentity || !replay || !isComplete || !safeFrames.length) return null;
    return {
      stats: deriveMatchStats({ match: replay.match, participants: replay.participants, frames: safeFrames, timeline }),
      scores: getRevealedScores(timeline),
    };
  }, [payloadReadyForIdentity, replay, isComplete, safeFrames, timeline]);
  const navigation = usePostgameNavigation({
    identity: replayIdentityKey,
    matchID: archivedMode ? archivedMatchID : bgioProps.matchID,
    livePlayerID: liveGameOver ? livePlayerID : null,
    returnMatchID: props.returnMatchID,
    isPublicMatchmaking: bgioProps.isPublicMatchmaking,
    botMatch: bgioProps.isBotMatch,
  });
  const confirmingAlerts = Boolean(navigation.confirm);
  const statsControls = useRef(null);
  const replaySeekRef = useRef(null);
  const replayPanelTriggerRef = useRef(null);
  const statsReturnFocus = useRef(null);
  const statsTriggerRef = useRef(null);
  const replayEntry = useRef(null);
  const cancelQueuedReplay = () => dispatchActivation({ type: "cancelRequest", identityKey: replayIdentityKey });
  const openMatchStats = (camera, themeId, launcher) => {
    if (activation.intentPending) cancelQueuedReplay();
    statsReturnFocus.current = launcher;
    if (!replayActive) replayEntry.current = { ...replayEntry.current, identityKey: replayIdentityKey, camera };
    statsControls.current?.open(themeId);
  };
  const handleOpenReplay = useCallback((options = {}) => {
    replayEntry.current = { ...options, identityKey: replayIdentityKey };
    dispatchActivation({
      type: "requestReplay",
      payloadStatus: replayPayloadStatus,
      identityKey: replayIdentityKey,
    });
    if (replayPayloadStatus === "error") {
      retryReplayPayload();
    }
  }, [replayIdentityKey, replayPayloadStatus, retryReplayPayload]);

  useEffect(() => {
    dispatchActivation({
      type: "resetIdentity",
      identityKey: replayIdentityKey,
      replayActive: archivedMode,
    });
  }, [archivedMode, replayIdentityKey]);

  useEffect(() => {
    if (hookPayloadStatus !== "ready") return;
    dispatchActivation({
      type: "payloadReady",
      identityKey: hookPayloadIdentityKey,
    });
  }, [hookPayloadIdentityKey, hookPayloadStatus]);

  useEffect(() => {
    if (
      !activationReady ||
      !payloadReadyForIdentity ||
      sessionIdentityMatches
    ) {
      return;
    }
    const entry = replayEntry.current?.identityKey === replayIdentityKey ? replayEntry.current : null;
    dispatch({
      type: "startReplay",
      identityKey: replayIdentityKey,
      eventCount: timeline.events.length,
      isComplete,
      perspectiveId: archivedMode
        ? initialPerspectivePlayerID
        : bgioProps.playerID,
      startAtResult: Boolean(!archivedMode && entry?.startAtResult),
      eventIndex: archivedMode ? archivedInitialEventIndex : entry?.eventIndex,
    });
  }, [
    activationReady,
    archivedInitialEventIndex,
    archivedMode,
    bgioProps.playerID,
    initialPerspectivePlayerID,
    isComplete,
    payloadReadyForIdentity,
    replayIdentityKey,
    sessionIdentityMatches,
    timeline.events.length,
  ]);

  const allowKeyStep = useReplayKeyRepeat();
  useEffect(() => {
    if (!replayActive || displaySession.resultsOpen || confirmingAlerts) return undefined;
    const handleKeyDown = (event) => {
      const target = event.target;
      // Dismissing a review restores focus to one of these buttons. Arrow
      // keys should resume playback without requiring a click on the board.
      const reviewTrigger = target === statsTriggerRef.current ||
        target === replayPanelTriggerRef.current || target?.hasAttribute?.("data-replay-results-trigger");
      if (
        statsControls.current?.isOpen ||
        event.defaultPrevented ||
        target?.isContentEditable ||
        ["INPUT", "TEXTAREA", "SELECT"].includes(target?.tagName) ||
        (target?.tagName === "BUTTON" && !reviewTrigger)
      ) {
        return;
      }

      const keyboardAction = getReplayKeyboardAction(event);
      if (!keyboardAction) return;
      event.preventDefault();
      if (!allowKeyStep(event)) return;
      if (keyboardAction === "previousEvent") previousEvent();
      if (keyboardAction === "nextEvent") nextEvent();
      if (keyboardAction === "previousTurn") previousTurn();
      if (keyboardAction === "nextTurn") nextTurn();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [allowKeyStep, nextEvent, nextTurn, previousEvent, previousTurn, replayActive, displaySession.resultsOpen, confirmingAlerts]);

  const currentEvent =
    timeline.events[displaySession.eventIndex] ?? timeline.events[0] ?? null;
  const chatTurn = replay?.chatMessages?.length ? currentEvent?.displayTurn : null;
  const chatMessages = useMemo(
    () => buildReplayChatMessages(replay?.chatMessages ?? [], chatTurn ?? Infinity),
    [replay?.chatMessages, chatTurn]
  );
  // All gameplay rows are seekable throughout the replay. Only table talk
  // enters/leaves the transcript when the cursor crosses a remark.
  const lastRemark = currentEvent?.visibleLogEntries?.findLastIndex(entry => entry?.type === "table:talk") ?? -1;
  const logViewerId = displaySession.revealAllHands ? null : displaySession.perspectiveId;
  const replayLogEntries = useMemo(() => getReplayLogEntries(
    replayTranscript, lastRemark + 1, logViewerId, displaySession.revealAllHands
  ), [replayTranscript, lastRemark, logViewerId, displaySession.revealAllHands]);
  const matchID =
    replay?.match?.bgioMatchId ?? replay?.match?.replayId ?? bgioProps.matchID;
  const entry = replayEntry.current?.identityKey === replayIdentityKey ? replayEntry.current : null;
  const displayProps = replayActive
    ? {
        ...buildReplayGameScreenProps({
          event: currentEvent,
          replayLogEntries,
          perspectiveId: displaySession.perspectiveId,
          revealAllHands: displaySession.revealAllHands,
          matchID,
          matchData: replayMatchData,
          resultsOpen: displaySession.resultsOpen,
          isComplete,
        }),
        replayLastState: timeline.events.at(-1)?.state,
        resultViewerId: archivedMode ? initialPerspectivePlayerID : bgioProps.playerID,
        resultEndReason: replay?.match?.endReason,
        ratingResult,
        chatMessages,
        replayChatUnavailable: !replay?.chatMessages?.length,
        initialBoardCamera: entry?.camera,
        focusResultPillOnEntry: Boolean(entry?.startAtResult && entry.eventIndex == null),
        onReplayResultsOpen: () => dispatch({ type: "openResults" }),
        onReplayResultsClose: () => dispatch({ type: "closeResults" }),
        onReplayLogEntrySelect: handleReplayLogEntrySelect,
        replayLogSeekIndexByKey: timeline.logEventIndexByKey,
        replayConsoleMobileOpen: displaySession.mobilePanelOpen,
        onReplayMobileMetaPanelOpen: () =>
          dispatch({ type: "setMobilePanelOpen", open: false }),
      }
    : {
        ...bgioProps,
        ratingResult,
        onLiveResult,
        postgameReplayStatus: replayPayloadStatus,
        onWatchReplay: handleOpenReplay,
        queuedReplayStatus: activation.intentPending && activation.identityKey === replayIdentityKey
          ? replayPayloadStatus : null,
        onRetryReplay: retryReplayPayload,
      };
  const victoryTarget =
    currentEvent?.state?.G?.core?.ruleset?.victoryPointsToWin ?? 10;
  const analysisFrameIndex = currentEvent?.frameIndex ?? null;
  const settleGraphView = useMemo(() => {
    if (!hasSettleGraphAnalysis || !settleGraphEnabled || analysisFrameIndex == null) return null;
    return buildSettleGraphAnalysisView({
      position: settleGraphAnalysisByFrame.get(analysisFrameIndex) ?? null,
      state: safeFrames[analysisFrameIndex]?.state ?? currentEvent?.state,
      nextState: safeFrames[analysisFrameIndex + 1]?.state ?? null,
      players: timeline.players,
    });
  }, [analysisFrameIndex, currentEvent?.state, hasSettleGraphAnalysis, safeFrames,
    settleGraphAnalysisByFrame, settleGraphEnabled, timeline.players]);
  // A chosen line belongs to its position; moving on clears it.
  const selectedSettleGraphRank = settleGraphSelection?.frameIndex === analysisFrameIndex
    ? settleGraphSelection.rank : null;
  const replayAnalysisOverlay = useMemo(
    () => (settleGraphView ? { ...settleGraphView.board, selectedRank: selectedSettleGraphRank } : null),
    [selectedSettleGraphRank, settleGraphView]
  );

  if (archivedMode && !replayActive) {
    return h(
      "div",
      {
        className:
          "replay-status-page grid min-h-[60vh] place-items-center p-ui-6",
        role: "status",
      },
      h(
        "span",
        {
          className:
            "settlehex-ui-pane inline-flex items-center gap-ui-3 px-ui-5 py-ui-4 type-action-small text-ink-primary",
        },
        h("span", { "aria-hidden": "true", className: "settlehex-ui-spinner" }),
        "Loading replay…"
      )
    );
  }

  return h(
    PostgameReview,
    {
      controls: statsControls,
      enabled: isComplete,
      navigation,
      preload: isComplete && (liveGameOver || archivedMode),
      identity: replayIdentityKey,
      review,
      session: replayActive ? displaySession : null,
      onHideResult: () => dispatch({ type: "closeResults" }),
      onStartReplay: () => handleOpenReplay({ startAtResult: true, camera: replayEntry.current?.camera }),
      status: replayPayloadStatus === "idle" ? "loading" : replayPayloadStatus,
      onRetry: retryReplayPayload,
      finalFocus: () => {
        if (confirmingAlerts) return false;
        const launcher = statsReturnFocus.current;
        if (launcher?.isConnected) return launcher;
        return replayPanelTriggerRef.current ?? false;
      },
      onWatchMoment: (eventIndex) => {
        // A moment closes the phone tray, taking its slider out of the tab order.
        statsReturnFocus.current = displaySession.mobilePanelOpen
          ? replayPanelTriggerRef.current : replaySeekRef.current;
        if (replayActive) dispatch({ type: "watchMoment", eventIndex });
        else handleOpenReplay({ startAtResult: true, eventIndex, camera: replayEntry.current?.camera });
      },
    },
    h(GameScreenWithEffects, {
      ...displayProps,
      // Keep the live finish actions when a player reviews their own game.
      // A separately opened archive already has Exit in the replay toolbar.
      postgameNavigation: { ...navigation, showHomeInResults: !archivedMode },
      ...(replayActive ? { replayAnalysisOverlay } : {}),
      onMatchStatsOpen: openMatchStats,
      onCancelQueuedReplay: cancelQueuedReplay,
    }),
    // Keep the same desktop disclosure behind the winner and through the
    // hand-off. A pending request uses the toolbar's loading/retry slot instead.
    replayActive || (previewFinish && !displayProps.queuedReplayStatus)
      ? h(ReplayPanel, {
          preview: !replayActive,
          replaySeekRef,
          replayPanelTriggerRef,
          statsTriggerRef,
          onStats: isComplete ? () => openMatchStats(null, readStoredThemeId(), statsTriggerRef.current) : undefined,
          moments: review?.stats.keyMoments,
          revealedScores: review?.scores,
          timeline,
          currentEvent: replayActive ? currentEvent : payloadReadyForIdentity ? timeline.events.at(-1) : null,
          currentEventIndex: displaySession.eventIndex,
          perspectiveId: displaySession.perspectiveId,
          revealAllHands: displaySession.revealAllHands,
          victoryTarget,
          replayMetadata: replay?.metadata,
          showDiagnostics: showReplayDiagnostics,
          analysis: productionAnalysis,
          settleGraph: hasSettleGraphAnalysis
            ? {
                view: settleGraphView,
                enabled: settleGraphEnabled,
                onEnabledChange: setSettleGraphEnabled,
                selectedRank: selectedSettleGraphRank,
                onSelectRank: (rank) => setSettleGraphSelection(
                  rank == null ? null : { frameIndex: analysisFrameIndex, rank }
                ),
              }
            : null,
          open: replayActive && displaySession.panelOpen,
          mobileOpen: displaySession.mobilePanelOpen,
          chartOpen: displaySession.chartOpen,
          onOpenChange: (open) => dispatch({ type: "setPanelOpen", open }),
          onMobileOpenChange: (open) => {
            if (!displaySession.resultsOpen && !statsControls.current?.isOpen && !confirmingAlerts) {
              dispatch({ type: "setMobilePanelOpen", open });
            }
          },
          onChartOpenChange: (open) =>
            dispatch({ type: "setChartOpen", open }),
          onPerspectiveChange: (perspectiveId) =>
            dispatch({ type: "setPerspective", perspectiveId }),
          onRevealAllHandsChange: (reveal) =>
            dispatch({ type: "setRevealAllHands", reveal }),
          onPreviousEvent: previousEvent,
          onNextEvent: nextEvent,
          onPreviousTurn: previousTurn,
          onNextTurn: nextTurn,
          onSeek: (eventIndex) => dispatch({ type: "scrub", eventIndex }),
        })
      : null
  );
}
