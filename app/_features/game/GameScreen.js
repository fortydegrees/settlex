"use client";
import { writeBrowserStorage } from "../../../lib/client/browserStorage.js";
import { AUDIO_MUTE_STORAGE_KEY, readStoredMute } from "../../../lib/client/audio.js";
import { usePendingMove } from "./model/usePendingMove";
import { getBoardPlayerAction, getPlacementInputFrame, getTurnInteractionFrame } from "./model/turnInteractionFrame";
import { MemoizedCatanBoard } from "./board/Board";
import { createBoardMomentum } from "./board/boardMomentum";
import {
  TransformWrapper,
  TransformComponent,
} from "react-zoom-pan-pinch";
import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { STANDARD_RULESET, getYearOfPlentyResourceCount } from "@settlehex/game-core";
import {
  Cog6ToothIcon,
  FlagIcon,
  QuestionMarkCircleIcon,
  SpeakerWaveIcon,
  SpeakerXMarkIcon,
} from "@heroicons/react/24/outline";

import { shouldCancelBuildAction } from "./hud/cancelBuildAction";
import {
  getGameStatus,
  shouldShowGameStatusTimer,
  STATUS_TYPES
} from "./model/gameStatus";
import {
  getDiceSeat,
  getDiceTone,
  getTurnAttentionReason,
  getSeatTurnRole,
  getTurnIndicatorState,
  getTurnStatusLines
} from "./model/turnIndicator";
import {
  getBuildPickupPieceType,
  shouldResetPlayerAction
} from "./hud/playerAction";
import {
  buildGameScreenDisplayModel,
  getGameOverTitle
} from "./model/gameScreenDisplayModel";
import { getMatchResult } from "./model/matchResult";
import { PostgameResultsButton } from "./dialogs/PostgameResultsButton";
import { getOpponentHudLayout } from "./hud/opponentHudLayout";
import { mergeVisibleLogEntries } from "../matches/presence/disconnectPresence";
import {
  presentDevCardPurchase,
  buildDiscardTransfers,
  buildMaritimeTradeTransfers,
  getMaritimeTradeEffectId,
  buildRobberStealTransfers
} from "./effects/cardTransferPayloads";
import {
  getDiscardRequirement,
  getHasBlockingModal,
  getTurnCommandState,
  getVisibleDiceRoll
} from "./model/gameScreenCommandState";
import {
  canRenderDevPlayModal,
  shouldCloseTradeDrawer
} from "./hud/turnUiState";

import { EffectsBoardWrapper, useLatestPropsOnEffect } from "bgio-effects/react";

import { PlayerActionContainer } from "./hud/PlayerActionContainer";
import { TurnStatusStrip } from "./hud/TurnControlCluster";
import { getResourceActionState } from "./hud/resourceActionSelection";
import { getMaritimeTradeResult } from "./hud/tradeSelection";
import { useTradeDrawerDraft } from "./hud/useTradeDrawer";
import { useDevCardSelection, useResourceActionDraft } from "./hud/useResourceAction";
import { MobileMetaFeedTrigger, MobilePlayerCockpit } from "./hud/MobilePlayerCockpit";
import { MobileMatchMenu } from "./hud/MobileMatchMenu";
import { OpponentPlayerBox } from "./hud/OpponentPlayerBox";
import { desktopDuelInset } from "./feed/desktopFeedLayout";
import { LeftMetaRail } from "./feed/LeftMetaRail";
import { isReplayChatUnavailable } from "./feed/chatMessages";
import { ChatMuteContext, useChatMutes } from "./feed/PlayerChatMenu";
import { AvatarReactionProvider } from "./reactions/AvatarReactions";
import { StatusBanner } from "../../ui/StatusBanner";
import { IdlePromptModal } from "./dialogs/IdlePromptModal";
import { ResignConfirmDialog } from "./dialogs/ResignConfirmDialog";
import { readResourceDisplay, ResourceDisplayContext, ResourceDrawerPreview, saveResourceDisplay } from "./hud/resourceDisplay";
import { GameRulesDialog, GameSettingsDialog } from "./dialogs/GameInfoDialogs";
import { LazyDialog } from "../../ui/LazyDialog";
import { GameEffects } from "./effects/GameEffects";
import { LowTimerCue } from "./hud/LowTimerCue";
import { createEffectBus } from "./effects/EffectBus";
import { playGameFinishTransition, watchWinningCard } from "./effects/gameFinishTransition";
import { createResourceDistributionRunner } from "./effects/resourceDistribution";
import { syncResourceFlightDisplay } from "./effects/resourceFlight";
import { createPieceHandoff, createPiecePlacementRunner } from "./effects/placePiece";
import { createDevCardPlayRunner } from "./effects/devCardPlay";
import { getChatMessageCueDecision } from "./effects/chatMessageCue";
import { createCardTransferRunner } from "./effects/cardTransfer";
import { createRobberMoveRunner } from "./effects/robberMove";
import { resolveRobberLandingCue } from "./effects/robberLandingCue";
import { createRobberStealGate } from "./effects/robberStealGate";
import { resolveAwardCue } from "./effects/awardCue";
import { createAwardClaimRunner } from "./effects/awardClaim";
import { playBuildPayment } from "./effects/buildPayment";
import {
  getDevCardPlayMotionPolicy,
  getDevCardPlayPerspective
} from "./effects/devCardPlayPerspective";
import {
  getVisibleDevCardsDuringReveal,
} from "./effects/dev-card-purchase/devCardPurchaseRevealModel";
import {
  createKnightDisplayOverride,
  getHandDuringParkedDevCardPlay,
  removeDevCardPlayActor,
  removeKnightDisplayOverride,
  removeStaleKnightActors,
  syncParkedDevCards,
  upsertKnightDisplayOverride
} from "./effects/devCardPlayPresentation";
import { getPendingProduction, getVisibleGameLog } from "./feed/animatedGameLog";
import { duelDiceRest, duelHudMode, duelSideWidth, getDuelLayout } from "./mobile-duel/mobileDuel";
import { useMobileDuel, getPlayedCardSlot as getDuelCardSlot } from "./mobile-duel/useMobileDuel";
import "./mobile-duel/mobileDuel.css";
import useWindowSize from "../../../lib/client/useWindowSize";
import { duelHudScale } from "./hud/desktopDuelLayout";
import { DEFAULT_RESERVED_UI_HEIGHT, getBoardLayout, shouldResetBoardViewport } from "./board/boardLayout";
import {
  DEFAULT_ROBBER_PLACEMENT_MOTION_MODE
} from "./board/robberPlacementMotion";
import { IconButton } from "../../ui/IconButton";
import { Tooltip, TooltipProvider } from "../../ui/Tooltip";
import { Howler } from "howler";
import { SETTLEHEX_THEME_STORAGE_KEY } from "../theme/themes";
import { readStoredThemeId } from "../theme/readStoredThemeId";
import { SETTLEHEX_TABLE_BACKGROUND } from "../theme/backgrounds";
import { TurnTableGlow } from "./hud/TurnTableGlow";
import {
  clearLastActiveMatch,
  readLastActiveMatch
} from "../matches/session/activeMatchStorage";
import { shouldAutoReady } from "./model/preGameReady";
import {
  buildSandboxAwardClaimPayload,
  buildSandboxDevCardPlayPayload,
  buildSandboxRobberMovePayload
} from "../dev/sandbox/effectPayloads";
import { useMatchAlerts } from "../matches/alerts/useMatchAlerts.js";
import { getCurrentMatchAlertGameRegistration } from "../matches/alerts/matchAlertProviderActions.js";
import { tabAttention } from "../../../lib/client/tabAttention";
import { getGamePageTitle } from "./model/gamePageTitle";
import { useMatchClockAndPresence } from "../matches/presence/useMatchClockAndPresence";
import { selectPresentedTimer } from "../matches/presence/timerSnapshot";
import { resolveStageKey } from "../../../server/stagePolicy";
import { useIdleAcknowledgement } from "../matches/presence/useIdleAcknowledgement";
import { loadPostgameDialogs, ResultDialog } from "./dialogs/PostgameReview";
import { REPLAY_RAIL_MIN_WIDTH } from "../replay/components/replayPanelLayout";

let postgameOverlayPromise;
const loadPostgameOverlay = () =>
  (postgameOverlayPromise ??= import("./dialogs/PostgameOverlay"));
const LazyPostgameOverlay = React.lazy(() =>
  loadPostgameOverlay().then((module) => ({
    default: module.PostgameOverlay
  }))
);

let devCardPurchaseRevealPromise;
const loadDevCardPurchaseReveal = () =>
  (devCardPurchaseRevealPromise ??= import("./effects/dev-card-purchase/DevCardPurchaseReveal"));
const LazyDevCardPurchaseReveal = React.lazy(() =>
  loadDevCardPurchaseReveal().then((module) => ({
    default: module.DevCardPurchaseReveal
  }))
);

const loadDeferredGameSurfaces = () =>
  Promise.all([
    loadPostgameDialogs(),
    loadPostgameOverlay(),
    loadDevCardPurchaseReveal()
  ]);

const topUtilityButtonClassName =
  "settlehex-ui-game-utility h-10 w-10 sm:h-12 sm:w-12";

function capturePlentyOrigins(effectId) {
  const origins = new Map();
  const picker = document.querySelector("[data-plenty-effect]");
  if (!picker || picker.dataset.plentyEffect !== effectId || getComputedStyle(picker).visibility === "hidden") return origins;
  for (const button of picker.querySelectorAll("[data-plenty-resource]")) {
    const rect = (button.querySelector("img") ?? button).getBoundingClientRect();
    if (rect.width && rect.height) origins.set(button.dataset.plentyResource, rect);
  }
  return origins;
}

const copyRect = (rect) => {
  if (!rect) return null;
  return {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
    right: rect.right,
    bottom: rect.bottom,
  };
};


const LiveMatchContext = React.createContext(null);

export function GameScreen(bgioProps) {
  const matchAlerts = useMatchAlerts();
  const { registerCurrentGame } = matchAlerts;
  //playerAction is things that appear to the user (not spectator)
  //e.g. placeRoad, placeSettle, placeCity, moveRobber, trading
  //but i think we want this controlled by server/gameState
    //e.g. if disconnect after placing one road of RB, reconnect will want to prompt to place second road
  const [playerAction, setPlayerAction] = useState(null);
  const [buildPickup, setBuildPickup] = useState(null);
  const [devCardPurchase, renderDevCardPurchase] = useState(null);
  const activeDevCardReveal = devCardPurchase?.cardType ? devCardPurchase : null;
  const pendingDevCardReveal = activeDevCardReveal ? null : devCardPurchase;
  const [landingReveal, setLandingReveal] = useState(null);
  const [opponentDraws, setOpponentDraws] = useState([]);
  const [winningCard, setWinningCard] = useState(null);
  const holdWinningCard = useCallback((payload) => {
    const card = { payload, settled: false };
    setWinningCard(card);
    return () => setWinningCard(current => current === card ? { ...card, settled: true } : current);
  }, []);
  const waitingForCard = winningCard?.settled === false;
  const [tradeDrawer, setTradeDrawer] = useState(null); // { key, preset, openedAfterLogId }
  const tradeOpenCount = useRef(0);
  const closeTradeDrawer = useCallback(() => setTradeDrawer(null), []);
  const [readySent, setReadySent] = useState(false);
  const [isMuted, setIsMuted] = useState(readStoredMute);
  const [themeId] = useState(readStoredThemeId);
  const [savedResourceDisplay, setSavedResourceDisplay] = useState(readResourceDisplay);
  const drawerPreview = React.useContext(ResourceDrawerPreview);
  const resourceDisplay = drawerPreview?.resourceDisplay ?? savedResourceDisplay;
  const handleResourceDisplayChange = (display) => {
    if (drawerPreview?.onResourceDisplayChange) {
      drawerPreview.onResourceDisplayChange(display);
    } else {
      setSavedResourceDisplay(display);
      saveResourceDisplay(display);
    }
  };
  const [resultView, setResultView] = useState(null);
  const showGameOverModal = resultView !== null;
  const [showPostgame, setShowPostgame] = useState(false);
  const navigation = bgioProps.postgameNavigation ?? { exit: () => { window.location.href = "/"; } };
  const [showResignConfirm, setShowResignConfirm] = useState(false);
  const [showGameSettings, setShowGameSettings] = useState(false);
  const [showGameRules, setShowGameRules] = useState(false);
  const [mobileMetaPanel, setMobileMetaPanel] = useState(null);
  const [showConnectionBanner, setShowConnectionBanner] = useState(false);
  const [knightDisplayOverrideByPlayerId, setKnightDisplayOverrideByPlayerId] =
    useState({});
  const robberPlacementMotionMode = DEFAULT_ROBBER_PLACEMENT_MOTION_MODE;
  const gameOverSeenRef = useRef(false);
  const resultPillButtonRef = useRef(null);
  const openReplayAfterClose = useRef(false);
  const replayEntryFocused = useRef(false);
  const hasSeenTransportConnectionRef = useRef(false);
  const boardRef = useRef(null);
  const effectLayerRef = useRef(null);
  const boardTransformRef = useRef(null);
  const momentumEnabled = bgioProps.boardMomentumEnabled !== false;
  const boardMomentum = useMemo(
    () => momentumEnabled ? createBoardMomentum({ boardRef, effectLayerRef }) : null,
    [momentumEnabled]
  );
  useEffect(() => boardMomentum?.attach(), [boardMomentum]);
  const settledBoardViewportRef = useRef(null);
  const placementLayerRef = useRef(null);
  const pieceHandoff = useMemo(() => createPieceHandoff(), []);
  const [landingPieces, setLandingPieces] = useState(() => new Map());
  const onPieceLanding = useCallback((piece, active) => {
    setLandingPieces((pieces) => {
      const next = new Map(pieces);
      const count = (next.get(piece) ?? 0) + (active ? 1 : -1);
      if (count > 0) next.set(piece, count);
      else next.delete(piece);
      return next;
    });
  }, []);
  const placementRoadLayerRef = useRef(null);
  const devCardDisplayRef = useRef(null);
  const devCardDisplayRectRef = useRef(null);
  const devCardPlayOriginRef = useRef(null);
  const devCardPlayActorStoreRef = useRef(new Map());
  // Two clicks can reach the command before the disabled dock is painted.
  // Keep ownership through confirmation, lazy loading and the entire flight.
  const purchaseRef = useRef(null);
  const setDevCardPurchase = useCallback((purchase) => {
    purchaseRef.current = purchase;
    renderDevCardPurchase(purchase);
  }, []);
  const latestGRef = useRef(bgioProps.G);
  latestGRef.current = bgioProps.G;
  const robberStealGateRef = useRef(null);
  if (!robberStealGateRef.current) robberStealGateRef.current = createRobberStealGate();
  const effectsBus = useMemo(() => createEffectBus(), []);
  const viewport = useWindowSize();
  const { width, height, isMeasured } = viewport;
  const liveMatch = React.useContext(LiveMatchContext);
  const { duelPreview } = bgioProps;
  const duelMode = duelPreview ? "compact" : duelHudMode(bgioProps, viewport);
  const compactDuel = duelMode === "compact";
  const overlayFeeds = duelMode === "tablet";
  const desktopDuel = overlayFeeds || duelMode === "desktop";
  const mobileDuel = useMobileDuel({
    enabled: compactDuel, presented: bgioProps, live: liveMatch, camera: boardTransformRef,
    buildPickup, setPlayerAction, setBuildPickup,
  });
  const getPlayedCardSlot = compactDuel ? getDuelCardSlot : undefined;
  useEffect(() => {
    if (!getPlayedCardSlot) return;
    for (const actor of devCardPlayActorStoreRef.current.values()) actor.reposition?.();
  }, [getPlayedCardSlot, width, height]);
  const isPhoneLayout = width > 0 && (compactDuel ||
    width < (bgioProps.isReplay === true ? REPLAY_RAIL_MIN_WIDTH : 640));
  const sideWidth = compactDuel || (isPhoneLayout && bgioProps.isReplay &&
    bgioProps.ctx.numPlayers === 2) ? duelSideWidth(viewport) : 0;
  const largeDuel = desktopDuel || (bgioProps.isReplay && bgioProps.ctx.numPlayers === 2);
  const hudScale = largeDuel ? duelHudScale(viewport, duelMode) : 1;
  const MatchMenu = duelPreview?.Menu ?? MobileMatchMenu;
  // In a compact replay, leave room above and below for the two visible hands.
  const boardLayoutReservedHeight = !isPhoneLayout ? DEFAULT_RESERVED_UI_HEIGHT * hudScale
    : bgioProps.isReplay ? Math.min(380, height * 0.67) : 0;
  const fitBoardToHands = compactDuel || overlayFeeds;
  const leftInset = useMemo(
    () => duelMode === "desktop" ? desktopDuelInset({ width, height }, bgioProps.G.tiles) : 0,
    [duelMode, width, height, bgioProps.G.tiles]
  );
  // The board and its moving pieces must use the same origin and tile size.
  const boardLayout = useMemo(
    () => fitBoardToHands || sideWidth
        ? getDuelLayout({ width, height }, bgioProps.isReplay === true)
        : getBoardLayout({ width, height, leftInset, reservedUiHeight: boardLayoutReservedHeight }),
    [fitBoardToHands, sideWidth, bgioProps.isReplay, width, height, leftInset, boardLayoutReservedHeight]
  );
  const diceRest = compactDuel ? duelDiceRest(viewport, boardLayout) : null;

  useEffect(() => {
    if (!isMeasured) return;
    const nextViewport = { width, height };
    if (!shouldResetBoardViewport(
      settledBoardViewportRef.current,
      nextViewport,
      window.matchMedia("(pointer: coarse)").matches
    )) {
      settledBoardViewportRef.current = nextViewport;
      return;
    }

    // Board geometry already follows the viewport. Drop the old camera offset
    // once resizing settles, keeping the board and in-progress actions mounted.
    const timeout = window.setTimeout(() => {
      boardTransformRef.current?.setTransform(0, 0, 1, 0);
      settledBoardViewportRef.current = nextViewport;
    }, 150);
    return () => window.clearTimeout(timeout);
  }, [width, height, isMeasured, boardTransformRef]);
  const playfieldCenterOffsetX = 0;
  const moves = bgioProps.moves;
  const isReplay = bgioProps.isReplay === true;
  const chatDisabled = isReplayChatUnavailable(bgioProps);
  const onWatchReplay = bgioProps.onWatchReplay;
  const onReplayMobileMetaPanelOpen =
    bgioProps.onReplayMobileMetaPanelOpen;

  useEffect(() => {
    if (isPhoneLayout) return;
    setMobileMetaPanel(null);
  }, [isPhoneLayout]);

  useEffect(() => {
    if (!isReplay || !bgioProps.replayConsoleMobileOpen) return;
    setMobileMetaPanel(null);
  }, [isReplay, bgioProps.replayConsoleMobileOpen]);

  const handleMobileMetaPanelChange = useCallback(
    (panelId) => {
      if (panelId === "chat" && chatDisabled) return;
      setMobileMetaPanel(panelId);
      if (isReplay && panelId) {
        onReplayMobileMetaPanelOpen?.();
      }
    },
    [isReplay, chatDisabled, onReplayMobileMetaPanelOpen]
  );

  useEffect(() => {
    const preload = () => {
      void loadDeferredGameSurfaces().catch(() => {});
    };

    if (typeof window.requestIdleCallback === "function") {
      const idleCallbackId = window.requestIdleCallback(preload, {
        timeout: 2000
      });
      return () => window.cancelIdleCallback?.(idleCallbackId);
    }

    const timeoutId = window.setTimeout(preload, 1500);
    return () => window.clearTimeout(timeoutId);
  }, []);

  //get the active playerID of who's watching
  //can be null for spectator?
  //TODO: handle null/spectator
  const playerID = bgioProps.playerID;
  const matchID = bgioProps.matchID ?? "default";
  const chatMutes = useChatMutes(isReplay ? null : `match:${matchID}:${playerID ?? "spectator"}`);
  const chatMessages = bgioProps.chatMessages;
  const chatCueStateRef = useRef(null);
  useEffect(() => {
    if (isReplay) return;
    const { play, nextState } = getChatMessageCueDecision({
      chatMessages: chatMessages ?? [],
      muted: chatMutes?.muted,
      playerID,
      now: Date.now(),
      prevState: chatCueStateRef.current
    });
    chatCueStateRef.current = nextState;
    if (play) effectsBus.emit({ type: "cue", payload: { name: "chat:message" } });
  }, [chatMessages, chatMutes, effectsBus, isReplay, playerID]);
  const resolveLandingCueForViewer = useCallback(
    ({ tileId, actorId }) =>
      resolveRobberLandingCue({
        core: latestGRef.current?.core,
        topology: latestGRef.current?.coreTopology,
        tileId,
        viewerPlayerId: playerID ?? null,
        actorId: actorId ?? null
      }),
    [playerID]
  );
  const handleLocalRobberLanded = useCallback(
    (tileId) => {
      effectsBus.emit({
        type: "cue",
        payload: {
          name: resolveLandingCueForViewer({ tileId, actorId: playerID })
        }
      });
    },
    [effectsBus, playerID, resolveLandingCueForViewer]
  );

  const turnFrame = getTurnInteractionFrame(bgioProps, liveMatch);
  const turnCore = turnFrame.G.core;
  const boardPlayerAction = getBoardPlayerAction(turnFrame, playerID, playerAction);
  const core = bgioProps.G.core;
  const ruleset = core?.ruleset ?? STANDARD_RULESET;
  const coreTurn = core?.turn;
  const gameOverState = bgioProps.ctx?.gameover ?? core?.gameOver;
  const isGameOver = Boolean(gameOverState);
  const devPlay = bgioProps.G.devCardPlay;
  const devPlayMode =
    devPlay?.type === "yearOfPlenty"
      ? "dev-yop"
      : devPlay?.type === "monopoly"
      ? "dev-monopoly"
      : null;
  const shouldCloseTradeDrawerNow = shouldCloseTradeDrawer({
    tradeOpen: Boolean(tradeDrawer),
    playerID,
    ctx: bgioProps.ctx,
    corePhase: core?.phase,
    isGameOver,
    playerAction
  });
  const tradeDrawerVisible = Boolean(tradeDrawer) && !shouldCloseTradeDrawerNow;
  const devPlayModalVisible =
    Boolean(devPlayMode) &&
    canRenderDevPlayModal({
      devPlay,
      playerID,
      ctx: bgioProps.ctx,
      corePhase: core?.phase,
      isGameOver
    });
  const displayModel = useMemo(
    () =>
      buildGameScreenDisplayModel({
        core,
        playerID,
        gameOverState,
        isGameOver,
        matchData: bgioProps.matchData,
        matchMetadata: bgioProps.matchMetadata
      }),
    [
      core,
      playerID,
      gameOverState,
      isGameOver,
      bgioProps.matchData,
      bgioProps.matchMetadata
    ]
  );
  const { mergedMatchData, nameMap, emojiMap, effectiveColorByPlayerId, playerViewMap, player, logPlayerMap, isWinner } = displayModel;
  // Names, colours and board topology belong to the recording. Keeping these
  // independent of the shown position lets the whole transcript stay in place.
  const lastState = bgioProps.replayLastState;
  const resultViewerId = isReplay ? bgioProps.resultViewerId : playerID;
  const lastGameOver = lastState?.ctx?.gameover ?? lastState?.G?.core?.gameOver;
  const lastModel = useMemo(() => lastState ? buildGameScreenDisplayModel({
    core: lastState.G?.core, playerID: resultViewerId, gameOverState: lastGameOver, isGameOver: Boolean(lastGameOver),
    matchData: bgioProps.matchData, matchMetadata: bgioProps.matchMetadata,
  }) : null, [lastState, lastGameOver, resultViewerId, bgioProps.matchData, bgioProps.matchMetadata]);
  const showFinalState = lastState && bgioProps.replayCanShowResults;
  const resultCore = showFinalState ? lastState.G?.core : core;
  const resultGameOver = showFinalState ? lastGameOver : gameOverState;
  const resultModel = showFinalState ? lastModel : displayModel;
  const { winnerId, winnerName, winnerVP, scoreboard, gameOverReasonText, postgameSummary } = resultModel;
  const resultEndReason = bgioProps.resultEndReason ?? resultGameOver?.reason;
  const ratingResult = bgioProps.ratingResult;
  const matchResult = useMemo(() => resultGameOver ? getMatchResult({
    scoreboard, reason: resultEndReason, viewerId: resultViewerId, ratingResult,
    metadata: resultModel.mergedMatchData, emojiMap: resultModel.emojiMap,
  }) : null, [resultGameOver, scoreboard, resultEndReason, resultViewerId, resultModel, ratingResult]);
  const resultTitle = getGameOverTitle({ isWinner: isWinner && !isReplay, winnerId, winnerName });
  const pageTitle = getGamePageTitle({ playerID, nameMap, isReplay });
  useEffect(() => tabAttention.setPageTitle(pageTitle), [pageTitle]);

  const botOpponents = useMemo(
    () => new Set(mergedMatchData.filter(seat =>
      String(seat?.id) !== String(playerID) &&
      (seat?.data?.participantType === "bot" || seat?.data?.isBot === true || seat?.data?.bot)
    ).map(seat => String(seat.id))),
    [mergedMatchData, playerID]
  );
  const hasBotOpponent = botOpponents.size > 0;

  useEffect(() => {
    const registration = getCurrentMatchAlertGameRegistration({
      isReplay,
      isGameOver,
      credentials: bgioProps.credentials,
      playerID,
      matchID,
      opponentType: hasBotOpponent ? "bot" : "human",
    });
    if (!registration) return undefined;
    return registerCurrentGame(registration);
  }, [
    bgioProps.credentials,
    hasBotOpponent,
    isGameOver,
    isReplay,
    matchID,
    playerID,
    registerCurrentGame
  ]);
  // Watching a replay from a seat should never turn narration into an instruction.
  const turnViewerId = isReplay ? null : playerID;
  const rawGameStatus = getGameStatus(turnCore, turnFrame.ctx, {
    playerAction: boardPlayerAction,
    viewerPlayerId: turnViewerId,
    playerMap: nameMap
  });
  // Use the frame's narration before the end-of-game title override.
  const replayStatusText = isReplay ? rawGameStatus.title : null;
  const localMatchSeat = mergedMatchData.find(
    (seat) => String(seat?.id) === String(playerID)
  );
  // Whose turn it is and who must act are separate facts (turnIndicator.js).
  const turnState = getTurnIndicatorState({
    core: turnCore,
    ctx: turnFrame.ctx,
    viewerPlayerId: turnViewerId,
    isGameOver,
  });
  // Only the credentialed local human is alerted, never a bot seat or a replay.
  const canAlertLocalSeat =
    !isReplay &&
    !isGameOver &&
    Boolean(bgioProps.credentials) &&
    playerID != null &&
    playerID !== "" &&
    localMatchSeat?.data?.participantType !== "bot" &&
    localMatchSeat?.data?.isBot !== true &&
    !Boolean(localMatchSeat?.data?.bot);
  const turnAttentionReason = getTurnAttentionReason({
    turnState,
    statusKind: rawGameStatus.kind,
    statusActivePlayerId: rawGameStatus.activePlayerId,
    canAlertLocalSeat,
  });
  const shouldRequestYourTurnAttention = turnAttentionReason === "your-turn";

  useEffect(() => {
    if (shouldRequestYourTurnAttention) {
      tabAttention.request("your-turn");
    } else {
      tabAttention.release("your-turn");
    }

    return () => {
      tabAttention.release("your-turn");
    };
  }, [shouldRequestYourTurnAttention]);
  // A discard on their turn needs you too, even though the turn is not yours.
  const shouldRequestYourMoveAttention = turnAttentionReason === "your-move";

  useEffect(() => {
    if (shouldRequestYourMoveAttention) {
      tabAttention.request("your-move");
    } else {
      tabAttention.release("your-move");
    }

    return () => {
      tabAttention.release("your-move");
    };
  }, [shouldRequestYourMoveAttention]);

  // Pair the server clock with the stage the controls currently offer.
  const synchronizeTimer = bgioProps.isMultiplayer === true && !isReplay;
  const timerSource = synchronizeTimer && liveMatch ? liveMatch : bgioProps;
  const {
    timerSnapshot: currentTimer,
    disconnectPresence,
    idlePresence,
    activeIdlePlayerId,
    disconnectStateByPlayerId,
    idleStateByPlayerId
  } = useMatchClockAndPresence({
    matchID,
    isReplay,
    synchronizeTimer,
    isConnected: !isGameOver && timerSource.isConnected !== false,
    timerSnapshot: timerSource.timerSnapshot,
    timerServerTimeMs: timerSource.timerServerTimeMs,
    disconnectPresence: bgioProps.disconnectPresence,
    disconnectServerTimeMs: bgioProps.disconnectServerTimeMs,
    idlePresence: bgioProps.idlePresence,
    idleServerTimeMs: bgioProps.idleServerTimeMs
  });
  const timerSnapshot = synchronizeTimer
    ? selectPresentedTimer(currentTimer, turnFrame.ctx?.turn, resolveStageKey(turnFrame))
    : currentTimer;
  const { idleAckError, isAcknowledgingIdle, handleAcknowledgeIdle } =
    useIdleAcknowledgement({
      matchID,
      playerID,
      credentials: bgioProps.credentials,
      activeIdlePlayerId,
      isGameOver
    });

  const latestLogProps = useLatestPropsOnEffect("*");
  const [pendingLogRows, setPendingLogRows] = useState(() => new Set());
  const pendingProduction = useMemo(
    () => getPendingProduction(bgioProps.G.gameLog, pendingLogRows),
    [bgioProps.G.gameLog, pendingLogRows]
  );
  const holdLogRows = useCallback((ids) => {
    if (!ids.length) return;
    setPendingLogRows((pending) => new Set([...pending, ...ids]));
  }, []);
  const releaseLogRows = useCallback((ids) => {
    setPendingLogRows((pending) => {
      if (ids == null) return pending.size ? new Set() : pending;
      if (!ids.some((id) => pending.has(id))) return pending;
      const next = new Set(pending);
      for (const id of ids) next.delete(id);
      return next;
    });
  }, []);
  useEffect(() => {
    if (!bgioProps.isConnected) releaseLogRows(null);
  }, [bgioProps.isConnected, releaseLogRows]);
  const logGameState = (isReplay ? bgioProps : latestLogProps).G;
  const gameLog = logGameState?.gameLog;
  const canonicalGameLogEntries = useMemo(
    () => {
      if (!Array.isArray(gameLog)) return [];
      return isReplay ? gameLog : getVisibleGameLog(gameLog, pendingLogRows, devCardPurchase, waitingForCard);
    },
    [gameLog, isReplay, pendingLogRows, devCardPurchase, waitingForCard]
  );
  const replayLogEntries = Array.isArray(bgioProps.replayLogEntries)
    ? bgioProps.replayLogEntries
    : canonicalGameLogEntries;
  const visibleLogEntries = useMemo(
    () =>
      isReplay
        ? replayLogEntries
        : mergeVisibleLogEntries(canonicalGameLogEntries, [
            ...(disconnectPresence?.events ?? []),
            ...(idlePresence?.events ?? [])
          ]),
    [
      isReplay,
      replayLogEntries,
      canonicalGameLogEntries,
      disconnectPresence,
      idlePresence
    ]
  );
  const resultOpen = isReplay ? bgioProps.replayResultsOpen : showGameOverModal;
  const desktopFinish = !isReplay && isGameOver && !!onWatchReplay &&
    isMeasured && width >= REPLAY_RAIL_MIN_WIDTH && !isPhoneLayout;
  const showResultsButton = isReplay
    ? bgioProps.replayCanShowResults !== false
    : isGameOver && gameOverSeenRef.current && (desktopFinish || (!showGameOverModal && !showPostgame));
  useEffect(() => {
    const button = resultPillButtonRef.current;
    if (bgioProps.focusResultPillOnEntry && !replayEntryFocused.current && button) {
      replayEntryFocused.current = true;
      button.focus({ preventScroll: true });
    }
  }, [bgioProps.focusResultPillOnEntry, showResultsButton]);

  const handleWatchReplay = useCallback(() => {
    onWatchReplay?.();
  }, [onWatchReplay]);
  const readBoardCamera = () => {
    const state = boardTransformRef.current?.instance?.transformState;
    return state ? { scale: state.scale, positionX: state.positionX, positionY: state.positionY } : null;
  };
  const openStats = (launcher = resultPillButtonRef.current) => {
    openReplayAfterClose.current = false;
    // The live result is finished even if the archive is still being prepared
    // when the player dismisses stats. The trophy reopens it.
    if (!isReplay) setResultView(null);
    if (bgioProps.onMatchStatsOpen) bgioProps.onMatchStatsOpen(readBoardCamera(), themeId, launcher);
    else setShowPostgame(true);
  };
  const closeResult = () => {
    if (isReplay) bgioProps.onReplayResultsClose?.();
    else {
      openReplayAfterClose.current = true;
      setResultView(null);
    }
  };
  const reopenResult = () => {
    openReplayAfterClose.current = false;
    bgioProps.onCancelQueuedReplay?.();
    if (isReplay) bgioProps.onReplayResultsOpen?.();
    else setResultView("review");
  };
  const clearBuildPickup = useCallback(() => {
    setBuildPickup(null);
  }, []);
  const handleDevCardPlayStart = useCallback((origin) => {
    if (purchaseRef.current) return false;
    devCardPlayOriginRef.current = origin;
    return true;
  }, []);
  const handleDevCardPurchaseStart = useCallback((snapshot) => {
    if (purchaseRef.current) return false;
    setDevCardPurchase({
      ...snapshot,
      afterLogId: latestGRef.current?.gameLog?.at(-1)?.id ?? 0,
    });
    return true;
  }, [setDevCardPurchase]);
  const getDevCardRevealDestination = useCallback(({ scroll = true } = {}) => {
    const dock = devCardDisplayRef.current;
    const slot = dock?.querySelector("[data-devcard-arrival]");
    if (slot) {
      // A crowded, scrollable bay can have the incoming group out of view.
      if (scroll) slot.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
      return { ...copyRect(slot.getBoundingClientRect()), isCard: true };
    }
    return copyRect(dock?.getBoundingClientRect());
  }, []);
  const startDevCardRevealFromEffect = useCallback((payload, onComplete) => {
    const pendingReveal = purchaseRef.current;
    if (!pendingReveal || pendingReveal.cardType ||
        String(pendingReveal.playerId) !== String(payload.playerId)) return onComplete?.();

    // On the first buy the bay stays closed through the reveal. The real
    // destination is measured after the hand has made room for the return.
    const destinationRect = copyRect(devCardDisplayRef.current?.getBoundingClientRect?.())
      ?? pendingReveal.triggerRect;
    if (!payload.cardType || !destinationRect) {
      setDevCardPurchase(null);
      return onComplete?.();
    }

    setDevCardPurchase({
      ...pendingReveal,
      onComplete,
      cardType: payload.cardType,
      confirmedAtMs: Date.now(),
      destinationRect,
      launchDelayMs: pendingReveal.preLaunchDelayMs ?? 0,
    });
  }, [setDevCardPurchase]);
  const clearDevCardPlayActors = useCallback(() => {
    devCardPlayOriginRef.current = null;
    const actors = devCardPlayActorStoreRef.current;
    for (const key of actors.keys()) removeDevCardPlayActor(actors, key);
    setKnightDisplayOverrideByPlayerId({});
  }, []);
  const freezeKnightDisplayFromPayload = useCallback((payload) => {
    const override = createKnightDisplayOverride(payload);
    if (!override) return;
    setKnightDisplayOverrideByPlayerId((current) =>
      upsertKnightDisplayOverride(current, {
        ...override,
        playerId: String(override.playerId)
      })
    );
  }, []);
  const releaseKnightDisplayFromPayload = useCallback((payload) => {
    if (!payload?.playerId) return;
    setKnightDisplayOverrideByPlayerId((current) =>
      removeKnightDisplayOverride(current, String(payload.playerId))
    );
  }, []);
  const emitLargestArmyAwardFromPayload = useCallback((payload, onAwardComplete) => {
    if (payload?.cardType !== "knight") return;
    const nextOwnerId = payload.nextLargestArmyOwnerId;
    if (nextOwnerId == null || String(nextOwnerId) !== String(payload.playerId) ||
        String(nextOwnerId) === String(payload.previousLargestArmyOwnerId)) return onAwardComplete?.();

    const baseEffectId = payload.effectId ?? `award:largest-army:${nextOwnerId}`;
    if (onAwardComplete) {
      const name = resolveAwardCue({
        awardType: "largestArmy", playerId: nextOwnerId,
        previousOwnerId: payload.previousLargestArmyOwnerId, viewerPlayerId: playerID,
      });
      if (name) effectsBus.emit({ type: "cue", payload: { name } });
    }
    effectsBus.emit({
      type: "award:claim",
      onComplete: onAwardComplete,
      payload: {
        effectId: `${baseEffectId}:largest-army`,
        awardType: "largestArmy",
        playerId: nextOwnerId,
        previousOwnerId: payload.previousLargestArmyOwnerId ?? null,
        playerColorId: effectiveColorByPlayerId[nextOwnerId],
        debugReplay: Boolean(payload.debugReplay)
      }
    });
  }, [effectsBus, effectiveColorByPlayerId, playerID]);
  const handleDevCardPlayResolveComplete = useCallback((payload, onAwardComplete) => {
    releaseKnightDisplayFromPayload(payload);
    emitLargestArmyAwardFromPayload(payload, onAwardComplete);
  }, [
    emitLargestArmyAwardFromPayload,
    releaseKnightDisplayFromPayload
  ]);

  useEffect(() => {
    if (isReplay) return;
    // Settled props can advance without a resolve effect on reconnect or
    // tab resume. Normal exits already in flight still own their actors.
    syncParkedDevCards(devCardPlayActorStoreRef.current, bgioProps.G.devCardPlay);
    for (const playerId of removeStaleKnightActors(
      devCardPlayActorStoreRef.current, bgioProps.G.pendingDevCardPlayAnimation
    )) {
      releaseKnightDisplayFromPayload({ playerId });
    }
  }, [bgioProps.G, isReplay, releaseKnightDisplayFromPayload]);

  const waitingForLanding = isGameOver && landingPieces.size > 0;
  const onLiveResult = bgioProps.onLiveResult;
  useEffect(() => {
    if (isReplay) {
      gameOverSeenRef.current = isGameOver;
      setResultView(null);
      setShowPostgame(false);
      return;
    }
    if (!isGameOver) {
      gameOverSeenRef.current = false;
      setResultView(null);
      setShowPostgame(false);
      return;
    }
    if (isMeasured && !gameOverSeenRef.current) {
      setShowPostgame(false);
      setPlayerAction(null);
      clearBuildPickup();
      closeTradeDrawer();
      if (waitingForCard) return watchWinningCard(() => setWinningCard(null));
      setDevCardPurchase(null);
      clearDevCardPlayActors();
      // A landing piece only joins the static board once its build completes.
      if (waitingForLanding) return;
      return playGameFinishTransition({
        bus: effectsBus,
        winnerId,
        reason: resultEndReason,
        afterCard: winningCard?.settled,
        gameLog: latestGRef.current.gameLog,
        onComplete: () => {
          gameOverSeenRef.current = true;
          setResultView("finish");
          onLiveResult?.();
        },
      });
    }
  }, [clearBuildPickup, clearDevCardPlayActors, closeTradeDrawer, effectsBus, isGameOver, isMeasured,
    isReplay, onLiveResult, resultEndReason, setDevCardPurchase, waitingForCard, waitingForLanding, winnerId, winningCard]);

  useEffect(() => {
    if (!isGameOver || !matchID || typeof window === "undefined") return;
    if (playerID == null || playerID === "") return;

    const activeMatch = readLastActiveMatch();
    if (!activeMatch) return;
    if (activeMatch.matchID !== matchID) return;
    if (String(activeMatch.playerID) !== String(playerID)) return;

    clearLastActiveMatch();
  }, [isGameOver, matchID, playerID]);

  useEffect(() => {
    setReadySent(false);
    setShowConnectionBanner(false);
    setWinningCard(null);
    setOpponentDraws(current => current.length ? [] : current);
    setDevCardPurchase(null);
    releaseLogRows(null);
    clearDevCardPlayActors();
    hasSeenTransportConnectionRef.current = false;
  }, [clearDevCardPlayActors, releaseLogRows, matchID, setDevCardPurchase]);

  useEffect(() => {
    devCardPlayOriginRef.current = null;
    const rect = copyRect(devCardDisplayRef.current?.getBoundingClientRect?.());
    if (rect) {
      devCardDisplayRectRef.current = rect;
    }
  }, [width, height]);

  useEffect(() => {
    if (bgioProps.isConnected) {
      hasSeenTransportConnectionRef.current = true;
      setShowConnectionBanner(false);
      return;
    }

    if (!hasSeenTransportConnectionRef.current || isGameOver) {
      setShowConnectionBanner(false);
      return;
    }

    const timeoutId = setTimeout(() => {
      setShowConnectionBanner(true);
    }, 1200);

    return () => clearTimeout(timeoutId);
  }, [bgioProps.isConnected, isGameOver]);

  useEffect(() => {
    if (isReplay) return;
    if (
      !shouldAutoReady({
        readySent,
        playerID,
        phase: bgioProps.ctx?.phase,
        hasReadyMove: typeof moves?.readyUp === "function",
        isMultiplayer: bgioProps.isMultiplayer,
        isConnected: bgioProps.isConnected,
        matchData: bgioProps.matchData,
        readyByPlayerId: bgioProps.G?.preGame?.readyByPlayerId
      })
    ) {
      return;
    }

    moves.readyUp();
    setReadySent(true);
  }, [
    isReplay,
    readySent,
    playerID,
    moves,
    bgioProps.ctx?.phase,
    bgioProps.isMultiplayer,
    bgioProps.isConnected,
    bgioProps.matchData,
    bgioProps.G?.preGame?.readyByPlayerId
  ]);

  useEffect(() => {
    Howler.mute(isMuted);
    if (typeof window === "undefined") return;
    try {
      writeBrowserStorage(window.localStorage, AUDIO_MUTE_STORAGE_KEY, String(isMuted));
    } catch (err) {
      // ignore storage errors
    }
  }, [isMuted]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      writeBrowserStorage(window.localStorage, SETTLEHEX_THEME_STORAGE_KEY, themeId);
    } catch (err) {
      // ignore storage errors
    }
  }, [themeId]);

  const hideTimer =
    isGameOver ||
    !shouldShowGameStatusTimer(rawGameStatus, timerSnapshot);
  const visibleTimerSnapshot = hideTimer ? null : timerSnapshot;
  const gameStatus = isGameOver
    ? {
        ...rawGameStatus,
        kind: "game_over",
        title: "Game Over",
        text: "Game Over",
        activePlayerId: null,
        showTimer: false
      }
    : {
        ...rawGameStatus,
        showTimer: !hideTimer
      };
  useEffect(() => {
    if (
      shouldResetPlayerAction({
        playerAction,
        playerID,
        ctx: bgioProps.ctx,
        core,
        coreTopology: bgioProps.G?.coreTopology,
        corePhase: core?.phase,
        isGameOver
      })
    ) {
      setPlayerAction(null);
      clearBuildPickup();
    }
  }, [
    clearBuildPickup,
    playerAction,
    playerID,
    bgioProps.ctx,
    bgioProps.G?.coreTopology,
    core,
    core?.phase,
    isGameOver
  ]);

  useEffect(() => {
    if (buildPickup == null) return;
    if (getBuildPickupPieceType(playerAction) != null) return;
    clearBuildPickup();
  }, [buildPickup, clearBuildPickup, playerAction]);

  useEffect(() => {
    if (!shouldCloseTradeDrawerNow) {
      return;
    }

    closeTradeDrawer();
  }, [closeTradeDrawer, shouldCloseTradeDrawerNow]);

  useEffect(() => {
    if (tradeDrawer && !tradeDrawer.cardsInFlight && getMaritimeTradeResult(bgioProps.G.gameLog ?? [], playerID, tradeDrawer.openedAfterLogId)) {
      setTradeDrawer(current => current === tradeDrawer ? null : current);
    }
  }, [bgioProps.G.gameLog, playerID, tradeDrawer]);

  useEffect(() => {
    if (!pendingDevCardReveal) return undefined;

    const timeoutId = window.setTimeout(() => {
      if (purchaseRef.current === pendingDevCardReveal) setDevCardPurchase(null);
    }, 2000);

    return () => window.clearTimeout(timeoutId);
  }, [pendingDevCardReveal, setDevCardPurchase]);

  const playerDevCards = player?.devCards ?? null;
  const playerRevealId = player?.id ?? null;
  const displayDevCardsDuringReveal = getVisibleDevCardsDuringReveal({
    pendingReveal: pendingDevCardReveal,
    activeReveal: activeDevCardReveal,
    playerId: playerRevealId,
    playerDevCards: playerDevCards ?? [],
  });
  const localParkedDevCardType =
    devPlay?.playerId != null &&
    String(devPlay.playerId) === String(playerRevealId) &&
    ["roadBuilding", "yearOfPlenty", "monopoly"].includes(devPlay.type)
      ? devPlay.type
      : null;
  const displayDevCards = getHandDuringParkedDevCardPlay(
    displayDevCardsDuringReveal, localParkedDevCardType
  );
  const frozenVpSnapshot =
    activeDevCardReveal?.vpSnapshot ?? pendingDevCardReveal?.vpSnapshot ?? null;
  // Both seats keep their pre-award score until the token reaches its owner.
  const hudProps = waitingForCard && winningCard.payload.cardType === "knight"
    ? { ...bgioProps, G: { ...bgioProps.G, core: {
        ...core, awards: { ...core.awards, largestArmyOwnerId: winningCard.payload.previousLargestArmyOwnerId },
      } } }
    : bgioProps;
  const revealInFlight = devCardPurchase && String(devCardPurchase.playerId) === String(playerRevealId);
  const incomingDevCard = revealInFlight && landingReveal === activeDevCardReveal
    ? landingReveal?.cardType : null;
  const localKnightPlayInFlight =
    playerRevealId != null &&
    Boolean(knightDisplayOverrideByPlayerId[String(playerRevealId)]);
  const localDevCardPlayInFlight =
    localKnightPlayInFlight || Boolean(localParkedDevCardType);
  const displayPlayer = !player
    ? player
    : {
        ...player,
        devCards: displayDevCards,
      };

  const { needsToDiscard, discardCount } = getDiscardRequirement({
    isGameOver,
    coreTurn,
    playerID,
    player
  });
  const discardLog = bgioProps.G.gameLog;
  const turnNumber = bgioProps.ctx?.turn;
  const localResourceActionsEnabled = !isReplay && !isGameOver && Boolean(player);
  const activeDevPicker = devPlayModalVisible ? devPlayMode : null;
  const resourceActionState = useMemo(() => {
    if (!localResourceActionsEnabled) return null;
    return getResourceActionState({
      log: discardLog,
      playerId: playerID,
      turn: turnNumber,
      needsToDiscard,
      devPlayMode: activeDevPicker,
    });
  }, [localResourceActionsEnabled, discardLog, playerID, turnNumber, needsToDiscard, activeDevPicker]);
  const submittedDiscard = useRef(null);
  const discardActionKey = `settlehex:discard:${matchID}:${playerID}:${turnNumber}`;
  const [discardFlightKey, setDiscardFlightKey] = useState(null);
  const submittedPlenty = useRef(null);
  useEffect(() => {
    submittedDiscard.current = null;
    submittedPlenty.current = null;
  }, [matchID, playerID, turnNumber]);

  const handleDiscardConfirm = (resourcesToDiscard, slots) => {
    submittedDiscard.current = { effectId: `discard:${playerID}:turn-${turnNumber}`, key: discardActionKey, slots };
    bgioProps.moves.discardResources(resourcesToDiscard);
  };

  const discardCueActiveRef = useRef(false);
  useEffect(() => {
    const active =
      Boolean(player) && !isReplay && !isGameOver && needsToDiscard;
    if (active && !discardCueActiveRef.current) {
      effectsBus.emit({ type: "cue", payload: { name: "discard:required" } });
    }
    discardCueActiveRef.current = active;
  }, [effectsBus, isGameOver, isReplay, needsToDiscard, player]);

  const submittedTrade = useRef(null);
  const handleTradeConfirm = (payload, slots) => {
    submittedTrade.current = slots?.length ? {
      effectId: getMaritimeTradeEffectId({ playerId: playerID, turn: turnNumber, gameLogSeq: bgioProps.G.gameLogSeq }),
      drawerKey: tradeDrawer.key,
      slots,
    } : null;
    bgioProps.moves.maritimeTrade(payload);
  };

  const handleDevPlayConfirm = (payload) => {
    if (devPlay?.type === "yearOfPlenty") {
      // The authoritative resolve can arrive after the picker has slid away.
      submittedPlenty.current = { effectId: devPlay.effectId, origins: capturePlentyOrigins(devPlay.effectId) };
    }
    bgioProps.moves.confirmDevCardSelection(turnNumber, payload);
  };

  const handleTradeOpen = (resource) => {
    if (isReplay) return;
    // The dock hides while the drawer is open, so a second dock call only closes it.
    // A hand card always opens it.
    if (tradeDrawer && resource == null) {
      closeTradeDrawer();
      return;
    }
    // Tapping a hand card with the drawer open is handled inside the drawer.
    if (tradeDrawer) return;
    // Building and trading are mutually exclusive: Trade can be tapped mid-build, so cancel it first.
    setPlayerAction(null);
    clearBuildPickup();
    tradeOpenCount.current += 1;
    setTradeDrawer({
      key: `${matchID}:${playerID}:${turnNumber}:trade:${tradeOpenCount.current}`,
      preset: resource ?? null,
      openedAfterLogId: bgioProps.G.gameLogSeq ?? 0
    });
  };

  const handleDevCardRevealComplete = useCallback(() => {
    purchaseRef.current?.onComplete?.();
    setDevCardPurchase(null);
  }, [setDevCardPurchase]);

  const handleResign = () => {
    if (isGameOver) return;
    if (typeof moves.resign !== "function") return;
    setShowResignConfirm(true);
  };

  const handleConfirmResign = () => {
    setShowResignConfirm(false);
    moves.resign();
  };

  const { canRoll: turnAllowsRoll, canEnd: turnAllowsEnd } = getTurnCommandState({
    isGameOver,
    isConnected: !bgioProps.isMultiplayer || liveMatch?.isConnected !== false,
    playerID,
    ctx: turnFrame.ctx,
    liveCtx: liveMatch?.ctx ?? turnFrame.ctx,
    core: turnCore,
    coreTurn: turnCore?.turn
  });

  const command = turnAllowsRoll ? "rollDice" : turnAllowsEnd ? "endTurn" : null;
  const { isPending: turnCommandPending, begin: beginTurnCommand } = usePendingMove(
    command && JSON.stringify([matchID, playerID, turnFrame.ctx.turn, command])
  );
  const canRoll = turnAllowsRoll && !turnCommandPending;
  const canEnd = turnAllowsEnd && !turnCommandPending;
  const requestRoll = useCallback(() => {
    if (turnAllowsRoll && beginTurnCommand()) moves.rollDice();
  }, [moves, turnAllowsRoll, beginTurnCommand]);
  const requestEndTurn = useCallback(() => {
    if (turnAllowsEnd && beginTurnCommand()) moves.endTurn();
  }, [moves, turnAllowsEnd, beginTurnCommand]);

  const hasModalOpen = getHasBlockingModal({
    tradeDrawerVisible,
    needsToDiscard: !isReplay && needsToDiscard,
    devPlayModalVisible: !isReplay && devPlayModalVisible,
    showGameOverModal,
    showPostgame,
    showGameSettings,
    showGameRules
  });

  //TODO: this will return multiple for non 1v1 games. handle in UI appropriately
  //const opponentID = bgioProps.G.players.map(p=>(p.id !== playerID) ? p.id : null).filter(p=>p!== null)[0]
  const opponents = useMemo(
    () =>
      Object.values(playerViewMap)
        .filter((view) => view.id !== playerID)
        .map((view) => ({
          ...view,
          name: nameMap[view.id],
          emoji: emojiMap[view.id]
        })),
    [emojiMap, nameMap, playerID, playerViewMap]
  );
  const { topOpponents: displayedOpponents, bottomOpponent } = useMemo(
    () =>
      getOpponentHudLayout({
        opponents,
        isNeutralViewer: playerID == null,
        isPhoneLayout,
        isReplay,
        pendingDiscards: coreTurn?.pendingDiscards,
      }),
    [isPhoneLayout, isReplay, opponents, playerID, coreTurn?.pendingDiscards]
  );
  const revealHands = isReplay && bgioProps.replayRevealAllHands === true;
  const handStrip = isReplay && (isPhoneLayout || (displayedOpponents.length > 1 && revealHands));
  const opponentRow = handStrip
    ? "settlehex-ui-focus max-w-full flex-nowrap overflow-x-auto pb-ui-3"
    : isReplay ? "w-full flex-wrap justify-center" : "";
  const handStripSize = !revealHands ? "w-max pt-ui-5" : isPhoneLayout
    ? "w-full max-w-md pt-ui-8"
    : "w-full pt-ui-8";
  // During a seven the stage deadline belongs to everyone who owes a discard.
  const turnTimer = !isReplay && visibleTimerSnapshot && coreTurn?.phase !== "robberDiscard" &&
    visibleTimerSnapshot.stageKey !== "main:robberDiscard"
    ? { timerSnapshot: visibleTimerSnapshot, statusType: gameStatus.statusType, statusKind: gameStatus.kind }
    : null;
  const discardCountByPlayerId = Object.fromEntries(
    Object.values(playerViewMap).map((view) => [
      String(view.id),
      Math.floor((Array.isArray(view.resources) ? view.resources.length : 0) / 2),
    ])
  );
  const turnStatusLines = getTurnStatusLines(rawGameStatus, {
    turnState,
    viewerPlayerId: turnViewerId,
    playerMap: nameMap,
    discardCountByPlayerId,
  });
  // Spectators have no action dock. On compact replays the controls occupy
  // the command slot, even when watching from a particular seat.
  const compactReplay = isPhoneLayout && isReplay;
  const isDiscarding = !isGameOver && gameStatus.statusType === STATUS_TYPES.DISCARDING;
  const spectatorStatus = (!player || compactReplay) && (
    <TurnStatusStrip
      statusLines={isDiscarding ? turnStatusLines : null}
      timerSnapshot={visibleTimerSnapshot}
      showTimer={isDiscarding && !isReplay}
      timerStatusType={gameStatus.statusType}
      timerStatusKind={gameStatus.kind}
    />
  );
  const spectatorMobileFeed = isPhoneLayout && !player && (
    <div className="pointer-events-auto w-[5.75rem] shrink-0 min-[400px]:w-[6.25rem]">
      <MobileMetaFeedTrigger activePanel={mobileMetaPanel} chatDisabled={chatDisabled} onOpen={handleMobileMetaPanelChange} />
    </div>
  );
  const diceSeat = getDiceSeat(turnState, bottomOpponent?.id ?? playerID);
  const diceTone = getDiceTone({ turnState, turnPhase: turnCore?.turn?.phase, canRoll });
  const localIdlePresence =
    playerID != null ? idleStateByPlayerId[playerID] ?? null : null;
  const activePlayerName =
    gameStatus.activePlayerId != null
      ? nameMap[gameStatus.activePlayerId] ?? `Player ${gameStatus.activePlayerId}`
      : null;
  const mobileCommandDiceRoll = getVisibleDiceRoll(logGameState);
  const showIdlePrompt =
    !isGameOver &&
    playerID != null &&
    activeIdlePlayerId != null &&
    String(activeIdlePlayerId) === String(playerID) &&
    disconnectStateByPlayerId[playerID] == null &&
    localIdlePresence != null;

  const resourceActionBlocked = bgioProps.isConnected === false || showIdlePrompt || Boolean(mobileMetaPanel) ||
    showGameSettings || showGameRules || showResignConfirm;
  const discardDraft = useResourceActionDraft(
    discardActionKey,
    player && !isReplay && bgioProps.isMultiplayer !== false ? discardActionKey : null,
    !needsToDiscard,
  );
  const devPickerKey = activeDevPicker ? `${matchID}:${playerID}:${turnNumber}:${activeDevPicker}` : null;
  const devPickerDraft = useDevCardSelection(
    bgioProps.isConnected === false ? null : devPickerKey,
    devPlay?.selection,
    (cards) => bgioProps.moves.setDevCardSelection(turnNumber, cards),
  );
  const { kind: actionKind, completed: completedDiscard } = resourceActionState ?? {};
  const resourceAction = actionKind === "discard" ? {
    key: discardActionKey,
    draft: discardDraft,
    kind: actionKind,
    count: completedDiscard?.cards.length ?? discardCount,
    completed: completedDiscard,
    cardsInFlight: discardFlightKey === discardActionKey,
    revision: bgioProps._stateID,
    onConfirm: handleDiscardConfirm,
    blocked: resourceActionBlocked,
  } : actionKind ? {
    key: devPickerKey,
    effectId: devPlay?.effectId,
    draft: devPickerDraft,
    kind: actionKind,
    count: actionKind === "dev-yop" ? getYearOfPlentyResourceCount(core) : 1,
    revision: bgioProps._stateID,
    onConfirm: handleDevPlayConfirm,
    blocked: resourceActionBlocked,
    showBankCounts: bgioProps.G.gameSettings?.showYearOfPlentyBankCounts === true,
  } : null;

  const tradeDraft = useTradeDrawerDraft();
  const tradeAction = tradeDrawer && tradeDrawerVisible && !isReplay ? {
    ...tradeDrawer,
    draftState: tradeDraft,
    revision: bgioProps._stateID,
    blocked: resourceActionBlocked,
    onConfirm: handleTradeConfirm,
    onClose: closeTradeDrawer,
  } : null;

  //const otherPlayerCards = bgioProps.G.players[opponentID].resourceCards; //TODO: horrible, clean up. might need to check if playerID exists (e.g. what about spectator)

  //we get a username here, being 'playerID' currently..

  const handleScreenClickCapture = (event) => {
    if (mobileDuel) return mobileDuel.onClickCapture(event);
    const target = event?.target;
    if (target?.closest?.(".player-chat-trigger, [data-player-chat]")) return;
    const targetIsActionCircle = Boolean(
      target?.closest?.('[data-action-circle="true"]')
    );
    if (
      shouldCancelBuildAction({
        playerAction,
        phase: bgioProps.ctx.phase,
        targetIsActionCircle
      })
    ) {
      setPlayerAction(null);
      clearBuildPickup();
    }
  };
  const allowInteractionSelector = '[data-allow-interaction="true"]';
  const handleContextMenu = (event) => {
    // Opt-in for future log/chat/status containers.
    if (event?.target?.closest?.(allowInteractionSelector)) return;
    event.preventDefault();
  };

  useEffect(() => {
    if (isReplay) return;
    const handleKeyDown = (event) => {
      if (event.defaultPrevented) return;
      if (event.code === "Escape") {
        if (getBuildPickupPieceType(playerAction) == null) return;
        event.preventDefault();
        setPlayerAction(null);
        clearBuildPickup();
        return;
      }
      if (event.code !== "Space") return;
      if (event.repeat) return;
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
        return;
      }

      const targetElement = event.target instanceof Element ? event.target : null;
      const isInteractiveControl = targetElement?.closest?.(
        'button, input, textarea, select, a[href], [contenteditable], [role="dialog"]'
      );
      if (isInteractiveControl) return;
      if (hasModalOpen) return;
      if (isGameOver) return;

      event.preventDefault();

      if (canRoll) {
        requestRoll();
        return;
      }
      if (canEnd) {
        setPlayerAction(null);
        clearBuildPickup();
        requestEndTurn();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    canRoll,
    canEnd,
    requestEndTurn,
    requestRoll,
    clearBuildPickup,
    hasModalOpen,
    isReplay,
    isGameOver,
    moves,
    playerAction
  ]);

  React.useLayoutEffect(() => {
    if (!isReplay) syncResourceFlightDisplay(effectLayerRef.current, resourceDisplay, themeId);
  }, [isReplay, resourceDisplay, themeId]);

  const effects = useMemo(() => {
    const getLayout = () => width && height ? boardLayout : null;
    return {
      resourceDistribution: ({ layerRef, boardRef, emitCue }) => {
        const runner = createResourceDistributionRunner({
          getLayerEl: () => layerRef.current,
          getTileEl: id => boardRef.current?.querySelector(`[data-board-tile="${id}"]`),
          getLayout,
          getBoardRect: () =>
            boardRef?.current?.getBoundingClientRect() ?? new DOMRect(),
          emitCue,
          playWhileHidden: true,
          themeId
        });

        return (event) => runner(event?.payload, event?.onComplete);
      },
      buildPayment: ({ layerRef }) => event => playBuildPayment(layerRef.current, event.payload, themeId),
      piecePlacement: ({ layerRef, boardRef, emitCue }) => {
        const runner = createPiecePlacementRunner({
          onPieceLanding,
          handoff: pieceHandoff,
          getLayerEl: (payload) =>
            payload?.pieceType === "road"
              ? placementRoadLayerRef.current
              : placementLayerRef.current,
          getLayout,
          getBoardRect: () =>
            boardRef?.current?.getBoundingClientRect() ?? new DOMRect(),
          getTiles: () => latestGRef.current?.tiles ?? [],
          getPlayerColor: (playerId) => effectiveColorByPlayerId[playerId] ?? "red",
          getViewerPlayerId: () => playerID,
          emitCue,
          playWhileHidden: true,
          useBoardSpace: true,
          themeId
        });

        return (event) => runner(event?.payload, event?.onCommit);
      },
      devCardReveal: ({ layerRef, emitCue }) => {
        const transferRunner = createCardTransferRunner({
          getLayerEl: () => layerRef.current,
          setOpponentDraws,
          resolveTransfers: (payload) => payload.transfers ?? [],
          emitCue,
          playWhileHidden: true,
          themeId
        });

        return (event) => presentDevCardPurchase(event, playerID, startDevCardRevealFromEffect, transferRunner);
      },
      cardTransfer: ({ layerRef, emitCue, afterPaint }) => {
        const runner = createCardTransferRunner({
          getLayerEl: () => layerRef.current,
          resolveTransfers: (payload) => payload.transfers ?? [],
          emitCue,
          playWhileHidden: true,
          themeId
        });

        return (event) => {
          const payload = event?.payload;
          if (!payload) return;

          if (event.type === "resource:maritime-trade") {
            const selection = submittedTrade.current;
            const ownTrade = selection && selection.effectId === payload.effectId;
            const setCardsInFlight = (cardsInFlight) => setTradeDrawer(current =>
              current?.key === selection.drawerKey ? { ...current, cardsInFlight } : current
            );
            if (ownTrade) {
              submittedTrade.current = null;
              setCardsInFlight(true);
            }
            runner({
              ...payload,
              transfers: buildMaritimeTradeTransfers(payload, selection)
            }, ownTrade ? () => setCardsInFlight(false) : undefined);
            return;
          }

          if (event.type === "resource:discard") {
            const selection = submittedDiscard.current;
            const ownDiscard = selection && selection.effectId === payload.effectId;
            if (ownDiscard) {
              submittedDiscard.current = null;
              setDiscardFlightKey(selection.key);
            }
            runner({
              ...payload,
              transfers: buildDiscardTransfers(payload, selection)
            }, ownDiscard ? () => setDiscardFlightKey(key => key === selection.key ? null : key) : undefined);
            return;
          }

          if (event.type === "resource:robber-steal") {
            const transfers = buildRobberStealTransfers({ payload, visibleResource: event.visibleResource });
            afterPaint(() => {
              robberStealGateRef.current.afterLanding(() =>
                runner({ ...payload, transfers }, event.onComplete)
              );
            });
          }
        };
      },
      robberMove: ({ emitCue, afterPaint }) => {
        const runner = createRobberMoveRunner({
          afterPaint,
          getLayerEl: () => placementLayerRef.current,
          getLayout,
          getTiles: () => latestGRef.current?.tiles ?? [],
          viewerPlayerId: playerID,
          emitCue,
          getLandingCueName: (payload) =>
            resolveLandingCueForViewer({
              tileId: payload?.toTileId,
              actorId: payload?.actorId
            }),
          onLanded: () => robberStealGateRef.current.land(),
          playWhileHidden: true,
          themeId
        });

        return (event) => {
          robberStealGateRef.current.arm();
          runner(event?.payload);
        };
      },
      awardClaim: ({ layerRef, emitCue, afterPaint }) => {
        const runner = createAwardClaimRunner({
          afterPaint,
          getLayerEl: () => layerRef.current,
          getRoadsByEdgeId: () => latestGRef.current?.core?.roadsByEdgeId ?? {},
          getPlayerColor: (playerId) => effectiveColorByPlayerId[playerId],
          getTargetEl: (_payload, id) => document.getElementById(id),
          emitCue,
          playWhileHidden: true
        });

        return (event) => runner(event?.payload, event?.onComplete);
      },
      devCardPlay: ({ layerRef, emitCue, afterPaint }) => {
        const runner = createDevCardPlayRunner({
          getPlayedCardSlot,
          getLayerEl: () => layerRef.current,
          afterPaint,
          getSourceEl: (payload, id) => {
            const sourceEl = document.getElementById(id);
            if (sourceEl) return sourceEl;
            if (String(payload?.playerId) !== String(playerID) || id !== `p${playerID}-devcards`) return null;
            // Prefer a live measurement; fall back to the cached rect when
            // the dev card display is unmounted at effect time.
            const liveRect = copyRect(
              devCardDisplayRef.current?.getBoundingClientRect?.()
            );
            if (liveRect) {
              devCardDisplayRectRef.current = liveRect;
            }
            const cachedRect = devCardDisplayRectRef.current;
            if (!cachedRect) return null;
            return {
              getBoundingClientRect: () => cachedRect
            };
          },
          getTargetEl: (_payload, id) => document.getElementById(id),
          getPerspective: (payload) =>
            getDevCardPlayPerspective({
              viewerPlayerId: playerID,
              actorPlayerId: payload.playerId
            }),
          getMotionPolicy: () =>
            getDevCardPlayMotionPolicy({
              reducedMotion:
                typeof window !== "undefined" &&
                typeof window.matchMedia === "function" &&
                window.matchMedia("(prefers-reduced-motion: reduce)").matches
            }),
          actorStore: devCardPlayActorStoreRef,
          emitCue,
          playWhileHidden: true,
          onStart: freezeKnightDisplayFromPayload,
          onResolveComplete: handleDevCardPlayResolveComplete,
          themeId
        });

        return (event) => {
          const payload = event.payload;
          if (payload?.phase === "start" && String(payload.playerId) === String(playerID)) {
            const origin = devCardPlayOriginRef.current;
            devCardPlayOriginRef.current = null;
            if (origin && origin.cardType === payload.cardType && String(origin.playerId) === String(playerID)) {
              return runner({ ...event, localCardRect: origin.rect });
            }
          }
          if (payload?.phase === "resolve" && payload.cardType === "yearOfPlenty" && String(payload.playerId) === String(playerID)) {
            const selection = submittedPlenty.current;
            submittedPlenty.current = null;
            // A timeout has no local Confirm click. Use the matching picker if it is still visible.
            const origins = selection?.effectId === payload.effectId && selection?.origins.size
              ? selection.origins : capturePlentyOrigins(payload.effectId);
            return runner({ ...event, plentyOrigins: origins });
          }
          return runner(event);
        };
      }
    };
  }, [
    width,
    height,
    boardLayout,
    onPieceLanding,
    pieceHandoff,
    effectiveColorByPlayerId,
    handleDevCardPlayResolveComplete,
    getPlayedCardSlot,
    freezeKnightDisplayFromPayload,
    playerID,
    resolveLandingCueForViewer,
    startDevCardRevealFromEffect,
    themeId
  ]);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    if (matchID !== "dev-sandbox") return undefined;

    const handleDevSandboxDevCardPlay = (event) => {
      const detail = event?.detail ?? {};
      if (detail.action === "reset") {
        clearDevCardPlayActors();
        return;
      }
      const phase = detail.phase === "resolve" ? "resolve" : "start";
      effectsBus.emit({
        type: phase === "resolve" ? "devcard:play:resolve" : "devcard:play:start",
        payload: buildSandboxDevCardPlayPayload({
          playerId: detail.playerId,
          cardType: detail.cardType,
          phase,
          fallbackPlayerId: opponents[0]?.id,
          viewerPlayerId: playerID,
          playerViewMap,
          largestArmyOwnerId: core?.awards?.largestArmyOwnerId ?? null
        })
      });
    };
    const handleDevSandboxRobberMove = (event) => {
      const detail = event?.detail ?? {};
      const payload = buildSandboxRobberMovePayload({
        detail,
        fallbackActorId: opponents[0]?.id,
        viewerPlayerId: playerID
      });
      effectsBus.emit({ type: "robber:move", payload });
      // The engine emits the steal alongside the move; the steal gate holds
      // the card until the hop lands, exactly as in a live game.
      if (detail.victimId != null) {
        effectsBus.emit({
          type: "resource:robber-steal",
          payload: {
            effectId: `${payload.effectId}:steal`,
            thiefId: payload.actorId,
            victimId: detail.victimId
          }
        });
      }
    };
    const handleDevSandboxAwardClaim = (event) => {
      const detail = event?.detail ?? {};
      const payload = buildSandboxAwardClaimPayload({
        detail,
        effectiveColorByPlayerId
      });
      effectsBus.emit({ type: "award:claim", payload });
      // The same per-viewer award sound the live game plays (see GameEffects).
      const cueName = resolveAwardCue({ ...payload, viewerPlayerId: playerID });
      if (cueName) effectsBus.emit({ type: "cue", payload: { name: cueName } });
    };

    window.addEventListener(
      "settlehex:dev-sandbox:devcard-play",
      handleDevSandboxDevCardPlay
    );
    window.addEventListener(
      "settlehex:dev-sandbox:robber-move",
      handleDevSandboxRobberMove
    );
    window.addEventListener(
      "settlehex:dev-sandbox:award-claim",
      handleDevSandboxAwardClaim
    );
    return () => {
      window.removeEventListener(
        "settlehex:dev-sandbox:devcard-play",
        handleDevSandboxDevCardPlay
      );
      window.removeEventListener(
        "settlehex:dev-sandbox:robber-move",
        handleDevSandboxRobberMove
      );
      window.removeEventListener(
        "settlehex:dev-sandbox:award-claim",
        handleDevSandboxAwardClaim
      );
    };
  }, [
    clearDevCardPlayActors,
    core?.awards?.largestArmyOwnerId,
    effectsBus,
    effectiveColorByPlayerId,
    matchID,
    opponents,
    playerID,
    playerViewMap
  ]);
  // console.log('p', player)
  // console.log('opps', opponents)
  const handleToggleMute = useCallback(() => {
    setIsMuted((prev) => !prev);
  }, []);
  const friendlyRobberRule = ruleset.friendlyRobber?.enabled
    ? `On up to ${ruleset.friendlyRobber.vpThreshold ?? 2} VP`
    : "Off";
  const gameRulesRows = [
    ["Ruleset", bgioProps.G?.rulesetId ?? "Custom"],
    ["Victory target", `${ruleset.victoryPointsToWin ?? 10} VP`],
    ["Discard limit", `${ruleset.discardLimit ?? 7} cards`],
    ["Bank trade", `${ruleset.tradeRates?.bank ?? 4}:1`],
    ["Ports", `${ruleset.tradeRates?.genericPort ?? 3}:1 / ${ruleset.tradeRates?.specificPort ?? 2}:1`],
    ["Friendly robber", friendlyRobberRule],
    ["Development cards", ruleset.devCardsEnabled === false ? "Off" : "On"],
  ];
  const postgameActions = showResultsButton && (
    <PostgameResultsButton onShow={reopenResult} buttonRef={resultPillButtonRef} onExit={navigation.exit}
      liveFinish={desktopFinish}
      onStats={bgioProps.onMatchStatsOpen ? event => openStats(event.currentTarget) : undefined}
      replayStatus={bgioProps.queuedReplayStatus} onRetry={bgioProps.onRetryReplay} />
  );
  return <ChatMuteContext.Provider value={chatMutes}>
    <AvatarReactionProvider match={liveMatch ?? bgioProps} blocked={isReplay || isGameOver || resourceActionBlocked}>
    <ResourceDisplayContext.Provider value={resourceDisplay}>
    <div
      className={`settlehex-game-screen select-none${compactDuel ? " mobile-duel" : ""}`}
      {...mobileDuel?.gestures}
      data-desktop-duel={desktopDuel || undefined}
      data-overlay-feeds={overlayFeeds || undefined}
      data-side-hands={sideWidth || undefined}
      data-large-duel={hudScale > 1 || undefined}
      data-duel-finished={compactDuel && !isReplay && isGameOver || undefined}
      data-opening={compactDuel ? bgioProps.ctx.phase === "placement" : undefined}
      data-reviewing={duelPreview ? isReplay : undefined}
      data-duel-stage={compactDuel ? bgioProps.ctx.activePlayers?.[playerID] ?? "waiting" : undefined}
      style={{
        "--duel-side": sideWidth ? `${sideWidth}px` : undefined,
        "--duel-dice-scale": diceRest?.scale,
        "--duel-dice-clearance": diceRest?.clearance ? `${diceRest.clearance}px` : undefined,
        "--duel-hud-scale": hudScale,
        background: SETTLEHEX_TABLE_BACKGROUND,
        width: "100vw", // Use viewport width to take the full screen width
        height: "100vh", // Use viewport height to take the full screen height
        overflow: "hidden", // Prevent scrollbars on the page
        position: "fixed", // Fix the object in place
        top: 0,
        left: 0,
        pointerEvents: mobileMetaPanel ? "auto" : undefined,
      }}
      onClickCapture={handleScreenClickCapture}
      onContextMenu={handleContextMenu}
    >
      {compactDuel && !duelPreview && <meta name="theme-color" content="#3985d4" />}
      {/* board in zoom/pan/pinch wrapper  */}
      <TransformWrapper
        ref={boardTransformRef}
        initialScale={bgioProps.initialBoardCamera?.scale}
        initialPositionX={bgioProps.initialBoardCamera?.positionX}
        initialPositionY={bgioProps.initialBoardCamera?.positionY}
        minPositionX={-500}
        minPositionY={-200}
        maxPositionX={500}
        maxPositionY={500}
        maxScale={6}
        minScale={0.3}
        disablePadding={true}
        doubleClick={{ mode: "toggle", disabled: compactDuel }}
        {...boardMomentum?.transformProps}
      >
        <TransformComponent wrapperClass="game-board-viewport">
          <MemoizedCatanBoard
            boardRef={boardRef}
            effectsBus={isReplay ? null : effectsBus}
            placementLayerRef={placementLayerRef}
            placementRoadLayerRef={placementRoadLayerRef}
            landingPieces={landingPieces}
            pieceHandoff={pieceHandoff}
            mobileDuel={mobileDuel}
            placementFrame={getPlacementInputFrame(bgioProps, liveMatch)}
            liveFrame={liveMatch}
            playerAction={boardPlayerAction}
            setPlayerAction={setPlayerAction}
            buildPickup={buildPickup}
            setBuildPickup={setBuildPickup}
            playerColorMap={effectiveColorByPlayerId}
            playerNames={nameMap}
            robberPlacementMotionMode={robberPlacementMotionMode}
            onRobberLanded={handleLocalRobberLanded}
            themeId={themeId}
            {...bgioProps}
            viewport={viewport}
            boardLayout={boardLayout}
          />
        </TransformComponent>
      </TransformWrapper>

      {activeDevCardReveal ? (
        <React.Suspense fallback={null}>
          <LazyDevCardPurchaseReveal
            reveal={activeDevCardReveal}
            onReserveChange={setLandingReveal}
            getDestinationRect={getDevCardRevealDestination}
            effectsBus={effectsBus}
            onComplete={handleDevCardRevealComplete}
          />
        </React.Suspense>
      ) : null}

      <TooltipProvider delay={0}>
        <div
          hidden={compactDuel ? true : undefined}
          className="fixed left-3 top-3 z-40 hidden sm:flex items-center gap-ui-1.5 sm:left-4 sm:top-4 sm:gap-ui-2"
          data-game-utility-cluster="true"
          data-allow-interaction="true"
        >
          <Tooltip label={isMuted ? "Unmute audio" : "Mute audio"}>
            <IconButton
              variant="utility"
              size="md"
              onClick={handleToggleMute}
              className={topUtilityButtonClassName}
              aria-label={isMuted ? "Unmute audio" : "Mute audio"}
              data-allow-interaction="true"
            >
              {isMuted ? (
                <SpeakerXMarkIcon className="h-5 w-5 sm:h-6 sm:w-6" aria-hidden="true" />
              ) : (
                <SpeakerWaveIcon className="h-5 w-5 sm:h-6 sm:w-6" aria-hidden="true" />
              )}
            </IconButton>
          </Tooltip>
          <Tooltip label="Game settings">
            <IconButton
              variant="utility"
              size="md"
              onClick={() => setShowGameSettings(true)}
              className={`hidden sm:inline-flex ${topUtilityButtonClassName}`}
              aria-label="Open game settings"
              data-allow-interaction="true"
            >
              <Cog6ToothIcon className="h-5 w-5 sm:h-6 sm:w-6" aria-hidden="true" />
            </IconButton>
          </Tooltip>
          <Tooltip label="Game rules">
            <IconButton
              variant="utility"
              size="md"
              onClick={() => setShowGameRules(true)}
              className={`hidden sm:inline-flex ${topUtilityButtonClassName}`}
              aria-label="Open game rules"
              data-allow-interaction="true"
            >
              <QuestionMarkCircleIcon className="h-5 w-5 sm:h-6 sm:w-6" aria-hidden="true" />
            </IconButton>
          </Tooltip>
        </div>
        {!isReplay && !isGameOver && !!player && !isPhoneLayout && (
          <div data-game-resign="" className="fixed right-3 top-3 z-40 hidden sm:block sm:right-4 sm:top-4" data-allow-interaction="true">
            <Tooltip label="Resign match" side="bottom" disabled={showResignConfirm}>
              <IconButton
                variant="utility"
                size="md"
                onClick={handleResign}
                className={topUtilityButtonClassName}
                aria-label="Resign match"
                aria-haspopup="dialog"
                data-allow-interaction="true"
              >
                <FlagIcon className="h-5 w-5 sm:h-6 sm:w-6" aria-hidden="true" />
              </IconButton>
            </Tooltip>
          </div>
        )}
      </TooltipProvider>

      {!showResultsButton ? (
        <div
          className={compactDuel ? "duel-menu" : "fixed right-3 top-3 z-40 sm:hidden"}
          data-allow-interaction="true"
        >
          <MatchMenu
            compact={compactDuel}
            isMuted={isMuted}
            onToggleMute={handleToggleMute}
            onOpenGameRules={() => setShowGameRules(true)}
            onOpenGameSettings={() => setShowGameSettings(true)}
            canResign={!isReplay && !isGameOver && !!player}
            onResign={handleResign}
          />
        </div>
      ) : null}

      {!compactDuel && postgameActions}

      {isMeasured && (
        <LeftMetaRail
          hudScale={hudScale}
          overlay={overlayFeeds}
          entries={visibleLogEntries}
          logArrivalMode={isReplay ? "quiet" : "live"}
          logContext={isReplay ? lastState?.ctx ?? bgioProps.ctx : latestLogProps.ctx}
          boardTiles={lastState?.G?.tiles}
          activeEntryKey={
            isReplay ? bgioProps.replayActiveLogEntryKey : null
          }
          onEntrySelect={
            isReplay ? bgioProps.onReplayLogEntrySelect : null
          }
          seekIndexByKey={isReplay ? bgioProps.replayLogSeekIndexByKey : undefined}
          logPlayerMap={lastModel?.logPlayerMap ?? logPlayerMap}
          themeId={themeId}
          playerID={playerID}
          bgioProps={bgioProps}
          mobileActivePanel={mobileMetaPanel}
          onMobileActivePanelChange={handleMobileMetaPanelChange}
          isPhoneLayout={isPhoneLayout}
        />
      )}

      {spectatorMobileFeed && !bottomOpponent && (
        <div
          className={`pointer-events-none fixed inset-x-ui-3 z-40 flex gap-ui-2 ${isReplay ? "bottom-[calc(5.5rem+env(safe-area-inset-bottom))]" : "bottom-[calc(0.6rem+env(safe-area-inset-bottom))]"}`}
        >
          {spectatorMobileFeed}
          {!isReplay && spectatorStatus}
        </div>
      )}
      {compactReplay && !duelPreview && (
        <div className="pointer-events-none fixed inset-x-0 top-ui-1 z-30 flex justify-center px-ui-3 max-sm:pr-ui-16">
          {spectatorStatus}
        </div>
      )}
      {!isPhoneLayout && !player && (
        <div className={`pointer-events-none fixed right-ui-4 z-30 ${bottomOpponent ? "bottom-[8.5rem] lg:bottom-ui-4 lg:max-w-[calc(25vw-2rem)]" : "bottom-ui-4"}`}>
          {spectatorStatus}
        </div>
      )}

      <GameSettingsDialog
        open={showGameSettings}
        onOpenChange={setShowGameSettings}
        mobileConfirmations={mobileDuel?.confirmations}
        isMuted={isMuted}
        onToggleMute={handleToggleMute}
        resourceDisplay={resourceDisplay}
        onResourceDisplayChange={handleResourceDisplayChange}
        themeId={themeId}
      />

      <GameRulesDialog
        open={showGameRules}
        onOpenChange={setShowGameRules}
        rows={gameRulesRows}
        ruleset={ruleset}
        themeId={themeId}
      />

      {!isReplay && (
        <GameEffects
          effectLayerRef={effectLayerRef}
          effectsBus={effectsBus}
          boardRef={boardRef}
          effects={effects}
          currentPlayerId={bgioProps.ctx?.currentPlayer}
          playerID={playerID}
          phase={bgioProps.ctx?.phase}
          gameOverState={gameOverState}
          animateDiceResult={Boolean(player && (!isPhoneLayout || compactDuel) && !isGameOver)}
          onHoldLogRows={holdLogRows}
          onReleaseLogRows={releaseLogRows}
          onWinningCard={holdWinningCard}
          isWinner={isWinner}
          gameStartMatchID={matchID}
          audioSettings={{ muted: isMuted }}
          presentRollDistribution={bgioProps.presentRollDistribution}
          preloadSounds
        />
      )}
      {!isReplay && (
        <LowTimerCue
          effectsBus={effectsBus}
          timerSnapshot={visibleTimerSnapshot}
          statusType={gameStatus?.statusType}
          statusKind={gameStatus?.kind}
          // Tick only for the local player's own clock -- the visual alert
          // still covers the opponent's turn, but audio urgency is personal.
          enabled={
            !isGameOver &&
            player?.id != null &&
            gameStatus?.activePlayerId === player.id
          }
        />
      )}

      <TurnTableGlow on={!isReplay && turnState.viewerIsTurnOwner && turnState.phase !== "over"} />

      {/* our cards and action dock
TODO: accurately colour it
*/}
      <div>
      {!!player &&
        (isPhoneLayout ? (
          <MobilePlayerCockpit
            mobileDuel={mobileDuel}
            postgameActions={compactDuel && postgameActions}
            duelLog={compactDuel ? canonicalGameLogEntries : undefined}
            pendingTurn={compactDuel && turnCommandPending ? command : null}
            setPlayerAction={setPlayerAction}
            buildPickup={buildPickup}
            setBuildPickup={setBuildPickup}
            effectsBus={effectsBus}
            bgioProps={hudProps}
            player={displayPlayer}
            pendingPayout={pendingProduction[player.id]}
            presence={disconnectStateByPlayerId[player.id] ?? idleStateByPlayerId[player.id] ?? null}
            onDevCardPlayStart={handleDevCardPlayStart}
            onDevCardPurchaseStart={handleDevCardPurchaseStart}
            devCardDisplayRef={devCardDisplayRef}
            displayDevCards={displayPlayer?.devCards ?? null}
            purchaseBusy={Boolean(revealInFlight)}
            incomingDevCard={incomingDevCard}
            keepDevCardShellMounted={Boolean(incomingDevCard || localDevCardPlayInFlight)}
            vpDisplayOverride={frozenVpSnapshot}
            knightDisplayOverride={
              player?.id != null
                ? knightDisplayOverrideByPlayerId[String(player.id)] ?? null
                : null
            }
            onTradeClick={handleTradeOpen}
            turnRole={getSeatTurnRole(turnState, player.id)}
            turnTimer={turnTimer}
            turnStatusLines={turnStatusLines}
            diceSeat={diceSeat}
            diceTone={diceTone}
            statusType={gameStatus.statusType}
            gameStatus={gameStatus}
            activePlayerName={activePlayerName}
            canRoll={canRoll}
            onRollDice={requestRoll}
            onEndTurn={requestEndTurn}
            canEnd={canEnd}
            timerSnapshot={visibleTimerSnapshot}
            themeId={themeId}
            resourceAction={resourceAction}
            tradeAction={tradeAction}
            activeMobileMetaPanel={mobileMetaPanel}
            chatDisabled={chatDisabled}
            onMobileMetaPanelOpen={handleMobileMetaPanelChange}
            showTurnControls={isReplay || !isGameOver}
            diceRoll={mobileCommandDiceRoll}
            dicePosition={duelPreview?.dicePosition ?? (sideWidth && !turnState.viewerIsTurnOwner ? "top" : "bottom")}
            readOnly={isReplay}
            replayStatusText={duelPreview ? replayStatusText : null}
          />
        ) : (
          <PlayerActionContainer
            desktopFeedReady={isMeasured && duelMode === "desktop"}
            hudScale={hudScale}
            effectsBus={effectsBus}
            setPlayerAction={setPlayerAction}
            buildPickup={buildPickup}
            setBuildPickup={setBuildPickup}
            bgioProps={hudProps}
            //playerID={bgioProps.playerID} //for multiplayer
            player={displayPlayer} //for testing/dev
            purchaseBusy={Boolean(revealInFlight)}
            incomingDevCard={incomingDevCard}
            pendingPayout={pendingProduction[player.id]}
            presence={disconnectStateByPlayerId[player.id] ?? idleStateByPlayerId[player.id] ?? null}
            onDevCardPlayStart={handleDevCardPlayStart}
            onDevCardPurchaseStart={handleDevCardPurchaseStart}
            devCardDisplayRef={devCardDisplayRef}
            displayDevCards={displayPlayer?.devCards ?? null}
            keepDevCardShellMounted={Boolean(incomingDevCard || localDevCardPlayInFlight)}
            vpDisplayOverride={frozenVpSnapshot}
            knightDisplayOverride={
              player?.id != null
                ? knightDisplayOverrideByPlayerId[String(player.id)] ?? null
                : null
            }
            onTradeClick={handleTradeOpen}
            turnRole={getSeatTurnRole(turnState, player.id)}
            turnTimer={turnTimer}
            turnStatusLines={turnStatusLines}
            diceSeat={diceSeat}
            diceTone={diceTone}
            statusType={gameStatus.statusType}
            gameStatus={gameStatus}
            canRoll={canRoll}
            onRollDice={requestRoll}
            onEndTurn={requestEndTurn}
            canEnd={canEnd}
            timerSnapshot={visibleTimerSnapshot}
            themeId={themeId}
            layoutOffsetX={playfieldCenterOffsetX}
            resourceAction={resourceAction}
            tradeAction={tradeAction}
            showTurnControls={isReplay || !isGameOver}
            readOnly={isReplay}
            replayStatusText={replayStatusText}
          />
        ))}

      {bottomOpponent ? (
        <div
          className={`pointer-events-none fixed inset-x-0 z-30 flex justify-center px-ui-4 ${isPhoneLayout && isReplay ? "bottom-[calc(5.5rem+env(safe-area-inset-bottom))]" : "bottom-ui-4"}`}
          data-neutral-viewer-bottom-player="true"
          style={{
            transform: playfieldCenterOffsetX
              ? `translateX(${Math.round(playfieldCenterOffsetX)}px)`
              : undefined
          }}
        >
          <div className={`pointer-events-auto ${isPhoneLayout ? "flex w-full min-w-0 max-w-full flex-col items-center gap-ui-2" : ""}`}>
            {spectatorMobileFeed}
            <OpponentPlayerBox
              player={bottomOpponent}
              chatPlayer={!isReplay && !botOpponents.has(String(bottomOpponent.id)) ? logPlayerMap[bottomOpponent.id] : null}
              pendingPayout={pendingProduction[bottomOpponent.id]}
              draws={isReplay ? undefined : opponentDraws}
              gameLogSeq={bgioProps.G.gameLogSeq}
              compact={isPhoneLayout}
              revealHand={revealHands}
              themeId={themeId}
              presence={
                disconnectStateByPlayerId[bottomOpponent.id] ??
                idleStateByPlayerId[bottomOpponent.id] ??
                null
              }
              core={hudProps.G.core}
              coreTopology={bgioProps.G.coreTopology}
              turnRole={getSeatTurnRole(turnState, bottomOpponent.id)}
              turnTimer={turnTimer}
              knightDisplayOverride={
                knightDisplayOverrideByPlayerId[String(bottomOpponent.id)] ??
                null
              }
            />
          </div>
        </div>
      ) : null}

      </div>

      {/* MODALS */}
      <IdlePromptModal
          open={showIdlePrompt}
          remainingMs={localIdlePresence?.remainingMs ?? null}
          onAcknowledge={handleAcknowledgeIdle}
          isSubmitting={isAcknowledgingIdle}
          error={idleAckError}
        />

      <ResignConfirmDialog
        open={!isReplay && showResignConfirm}
        onOpenChange={setShowResignConfirm}
        onConfirm={handleConfirmResign}
      />

      <div>
      {(displayedOpponents.length > 0 || showConnectionBanner) && (
        <div
          data-game-opponents=""
          data-duel-opponent={compactDuel ? "" : undefined}
          data-postgame-opponents={(desktopFinish || isReplay) && !isPhoneLayout && displayedOpponents.length > 1
            ? displayedOpponents.length : undefined}
          className={
            isPhoneLayout
              ? `pointer-events-none fixed inset-x-0 z-30 flex flex-col items-center gap-ui-2 ${isReplay ? "top-14 px-ui-4" : "top-11 px-ui-14"}`
              : `pointer-events-none fixed inset-x-0 ${handStrip ? "top-2" : "top-10"} z-30 flex flex-col items-center gap-ui-3 px-ui-4`
          }
          style={{
            transform: playfieldCenterOffsetX
              ? `translateX(${Math.round(playfieldCenterOffsetX)}px)`
              : undefined,
          }}
        >
          {displayedOpponents.length > 0 && (
            <div
              data-opponent-count={displayedOpponents.length}
              data-live-phone={isPhoneLayout && !isReplay && !compactDuel || undefined}
              data-live-desktop={!isPhoneLayout && !isReplay && !desktopFinish || undefined}
              aria-label={handStrip ? "Replay players" : undefined}
              onKeyDown={handStrip ? (event) => event.stopPropagation() : undefined}
              tabIndex={handStrip ? 0 : undefined}
              data-replay-hands={handStrip && revealHands ? "revealed" : undefined}
              className={`pointer-events-auto flex items-start gap-ui-4 ${opponentRow} ${handStrip ? handStripSize : ""}`}
            >
              {displayedOpponents.map((opponent) => (
                <OpponentPlayerBox
                  key={opponent.id}
                  revealHand={revealHands}
                  themeId={themeId}
                  player={opponent}
                  chatPlayer={!isReplay && !botOpponents.has(String(opponent.id)) ? logPlayerMap[opponent.id] : null}
                  pendingPayout={pendingProduction[opponent.id]}
                  draws={isReplay ? undefined : opponentDraws}
                  gameLogSeq={bgioProps.G.gameLogSeq}
                  presence={disconnectStateByPlayerId[opponent.id] ?? idleStateByPlayerId[opponent.id] ?? null}
                  core={hudProps.G.core}
                  coreTopology={bgioProps.G.coreTopology}
                  turnRole={getSeatTurnRole(turnState, opponent.id)}
                  turnTimer={turnTimer}
                  diceDock={diceSeat === "opponent" && String(opponent.id) === turnState.turnOwnerId}
                  compact={handStrip}
                  knightDisplayOverride={
                    knightDisplayOverrideByPlayerId[String(opponent.id)] ?? null
                  }
                />
              ))}
            </div>
          )}

          <StatusBanner
            show={Boolean(showConnectionBanner)}
            variant="danger"
            title="Connection lost. Trying to reconnect…"
            className="pointer-events-auto max-w-lg"
          />
        </div>
      )}

      </div>

      <ResultDialog
        preload={isReplay ? bgioProps.replayCanShowResults : isGameOver}
        open={Boolean(resultOpen && !navigation.confirm)}
        result={matchResult}
        core={resultCore}
        finalFocus={navigation.confirm ? false : () => resultPillButtonRef.current ?? undefined}
        onOpenChangeComplete={(opened) => {
          if (opened || !openReplayAfterClose.current) return;
          openReplayAfterClose.current = false;
          onWatchReplay?.({ startAtResult: true, camera: readBoardCamera() });
        }}
        title={resultTitle}
        subtitle={
          resultGameOver?.reason === "victoryPoints"
            ? winnerVP != null
              ? `Victory Points: ${winnerVP}`
              : "Victory Points"
            : gameOverReasonText
        }
        scoreboard={scoreboard}
        isWinner={isWinner}
        liveFinish={resultView === "finish"}
        onWatchReplay={bgioProps.postgameReplayStatus === "error" ? bgioProps.onRetryReplay
          : isReplay || onWatchReplay ? closeResult : undefined}
        replayActive={isReplay}
        replayStatus={bgioProps.postgameReplayStatus}
        onViewSummary={openStats}
        navigation={navigation}
        onClose={closeResult}
      />

      <LazyDialog
        component={LazyPostgameOverlay}
        open={showPostgame}
        summary={postgameSummary}
        scoreboard={scoreboard}
        onWatchReplay={handleWatchReplay}
        onClose={() => {
          setShowPostgame(false);
          setResultView("review");
        }}
      />
    </div>
    </ResourceDisplayContext.Provider>
    </AvatarReactionProvider>
  </ChatMuteContext.Provider>;
}

const LiveGameScreenWithEffects = EffectsBoardWrapper(GameScreen, {
  // Wait until all effects have finished before updating state.
  updateStateAfterEffects: true,
});

const ReplayFrameContext = React.createContext(null);
const NO_REPLAY_EFFECT_PLUGINS = {};
function ReplayFrame() {
  const frameProps = React.useContext(ReplayFrameContext);
  return <GameScreen {...frameProps} />;
}
const ReplayEffectsBoundary = React.memo(EffectsBoardWrapper(ReplayFrame));

export function GameScreenWithEffects(props) {
  if (props.isReplay !== true) {
    return (
      <LiveMatchContext.Provider value={props}>
        <LiveGameScreenWithEffects {...props} />
      </LiveMatchContext.Provider>
    );
  }

  // Replay snapshots are already settled. Give shared components an inert
  // effects context and deliver frames directly to the screen.
  return (
    <ReplayFrameContext.Provider value={props}>
      <ReplayEffectsBoundary plugins={NO_REPLAY_EFFECT_PLUGINS} />
    </ReplayFrameContext.Provider>
  );
}
