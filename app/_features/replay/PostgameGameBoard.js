"use client";

import {
  Fragment,
  createElement as h,
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useState,
  lazy,
  useRef,
} from "react";
import { GameScreenWithEffects } from "../game/GameScreen";
import { registerMatchUnloadWarning } from "../matches/room/matchUnloadWarning.js";
import { ReplayPanel } from "./components/ReplayPanel";
import {
  buildReplayChatMessages,
  getReplayKeyboardAction,
  getReplayEventIndexForFrame,
} from "./replayClientState";
import {
  buildReplayGameScreenProps,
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
import { deriveProductionAnalysis } from "../../../lib/replays/deriveProductionAnalysis.js";
import {
  buildSettleGraphAnalysisView,
  indexSettleGraphAnalysis,
} from "./settleGraphAnalysisView";

import { LazyDialog } from "../../ui/LazyDialog";

const ReplayMatchStats = lazy(() => import("./ReplayMatchStats"));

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
    onReplayLibraryOpen = null,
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
      }),
    [replay?.participants, safeFrames]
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
  const chatMessages = useMemo(
    () => buildReplayChatMessages(replay?.chatMessages ?? []),
    [replay?.chatMessages]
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
  const [statsIdentity, setStatsIdentity] = useState(null);
  const replaySeekRef = useRef(null);
  const replayTrayTriggerRef = useRef(null);
  const focusWatchedMoment = useRef(false);
  const statsOpen = statsIdentity === replayIdentityKey && isComplete;
  const replayEntry = useRef(null);
  const cancelQueuedReplay = () => dispatchActivation({ type: "cancelRequest", identityKey: replayIdentityKey });
  const openMatchStats = (camera, themeId) => {
    cancelQueuedReplay();
    focusWatchedMoment.current = false;
    replayEntry.current = { identityKey: replayIdentityKey, camera, themeId };
    setStatsIdentity(replayIdentityKey);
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

  useEffect(() => {
    if (!replayActive || displaySession.resultsOpen || statsOpen) return undefined;
    const handleKeyDown = (event) => {
      const target = event.target;
      if (
        target?.isContentEditable ||
        ["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(target?.tagName)
      ) {
        return;
      }

      const keyboardAction = getReplayKeyboardAction(event);
      if (!keyboardAction) return;
      event.preventDefault();
      if (keyboardAction === "previousEvent") previousEvent();
      if (keyboardAction === "nextEvent") nextEvent();
      if (keyboardAction === "previousTurn") previousTurn();
      if (keyboardAction === "nextTurn") nextTurn();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [nextEvent, nextTurn, previousEvent, previousTurn, replayActive, displaySession.resultsOpen, statsOpen]);

  const currentEvent =
    timeline.events[displaySession.eventIndex] ?? timeline.events[0] ?? null;
  const matchID =
    replay?.match?.bgioMatchId ?? replay?.match?.replayId ?? bgioProps.matchID;
  const entry = replayEntry.current?.identityKey === replayIdentityKey ? replayEntry.current : null;
  const displayProps = replayActive
    ? {
        ...buildReplayGameScreenProps({
          event: currentEvent,
          logEntries: timeline.events.at(-1)?.visibleLogEntries ?? [],
          perspectiveId: displaySession.perspectiveId,
          revealAllHands: displaySession.revealAllHands,
          matchID,
          matchData: replayMatchData,
          resultsOpen: displaySession.resultsOpen,
          isComplete,
        }),
        replayFinalState: isComplete ? timeline.events.at(-1)?.state : null,
        resultViewerId: archivedMode ? initialPerspectivePlayerID : bgioProps.playerID,
        resultEndReason: replay?.match?.endReason,
        ratingResult,
        chatMessages,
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
    Fragment,
    null,
    h(GameScreenWithEffects, {
      ...displayProps,
      returnMatchID: props.returnMatchID,
      ...(replayActive ? { replayAnalysisOverlay } : {}),
      matchStatsOpen: statsOpen,
      onMatchStatsOpen: openMatchStats,
      onCancelQueuedReplay: cancelQueuedReplay,
    }),
    h(LazyDialog, {
      component: ReplayMatchStats,
      open: statsOpen,
      replay: payloadReadyForIdentity ? replay : null,
      frames: safeFrames,
      timeline,
      themeId: entry?.themeId,
      status: replayPayloadStatus === "idle" ? "loading" : replayPayloadStatus,
      onRetry: retryReplayPayload,
      onClose: () => setStatsIdentity(null),
      finalFocus: () => focusWatchedMoment.current ? replaySeekRef.current ?? replayTrayTriggerRef.current ?? false : undefined,
      onWatchMoment: (eventIndex) => {
        focusWatchedMoment.current = true;
        setStatsIdentity(null);
        if (replayActive) dispatch({ type: "watchMoment", eventIndex });
        else handleOpenReplay({ startAtResult: true, eventIndex, camera: replayEntry.current?.camera });
      },
    }),
    replayActive && !displaySession.resultsOpen
      ? h(ReplayPanel, {
          replaySeekRef,
          replayTrayTriggerRef,
          timeline,
          currentEvent,
          currentEventIndex: displaySession.eventIndex,
          perspectiveId: displaySession.perspectiveId,
          revealAllHands: displaySession.revealAllHands,
          victoryTarget,
          onLibraryOpen: onReplayLibraryOpen,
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
          open: displaySession.panelOpen,
          mobileOpen: displaySession.mobilePanelOpen,
          chartOpen: displaySession.chartOpen,
          onOpenChange: (open) => dispatch({ type: "setPanelOpen", open }),
          onMobileOpenChange: (open) =>
            dispatch({ type: "setMobilePanelOpen", open }),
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
          onSeek: seekReplayEvent,
        })
      : null
  );
}
