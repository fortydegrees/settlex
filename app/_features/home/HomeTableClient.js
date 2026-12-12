"use client";
import { readStoredMute, soundUrl } from "../../../lib/client/audio.js";

import { LazyDialog } from "../../ui/LazyDialog";

import { useRouter } from "next/navigation";
import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { markGameStartTransition } from "../game/effects/gameStartTransition.js";
import { HomeDemoBoardPoster } from "./demo/HomeDemoBoardPoster";
import { createHomeDemoPieceState } from "./demo/homeDemoSequence";
import { getHomeDemoLayoutOptions } from "./demo/homeDemoLayout";
import { SETTLEGRAPH_BOT_KEY, useLobbyHomeActions } from "../matches/lobby/useLobbyHomeActions";
import { useMatchAlerts } from "../matches/alerts/useMatchAlerts.js";
import { consumePlayOnlineIntent } from "../matches/matchmaking/matchmakingRescue.js";
import { SETTLEHEX_TABLE_BACKGROUND } from "../theme/backgrounds";
import { HomeTitleChrome, buildSystemActions } from "./HomeTitleChrome";
import { SiteAccountMenu, preloadAccountDialogs } from "../account/SiteAccountMenu";
import { OpeningLobbyRoom } from "../matches/lobby/OpeningLobbyRoom";
import { HomeErrorBanner } from "./HomeErrorBanner";
import { SearchingModal } from "./SearchingModal";
import "../theme/hudGlass.css";

// Reuse this account’s last visible modes while the return from a lobby refreshes them.
let lastHomeOpponents;
const NO_OPPONENTS = [];

let homeDemoBoardPromise;
const loadHomeDemoBoard = () =>
  (homeDemoBoardPromise ??= import("./demo/HomeDemoBoard"));
const LazyHomeDemoBoard = React.lazy(() =>
  loadHomeDemoBoard().then((module) => ({ default: module.HomeDemoBoard }))
);

let homeDemoEffectBridgePromise;
const loadHomeDemoEffectBridge = () =>
  (homeDemoEffectBridgePromise ??= import("./demo/HomeDemoEffectBridge"));
const LazyHomeDemoEffectBridge = React.lazy(() =>
  loadHomeDemoEffectBridge().then((module) => ({
    default: module.HomeDemoEffectBridge,
  }))
);

const LazyBotOpponentDialog = React.lazy(() =>
  import("./BotOpponentDialog").then((module) => ({
    default: module.BotOpponentDialog,
  }))
);

const useBrowserLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;

const useGameStartSound = () => {
  const audioRef = useRef(null);

  // Fetch the cue before navigation so GameScreen can play it from cache
  // when the real board commits, rather than at the match-found event.
  const prime = useCallback(() => {
    if (audioRef.current) return;
    if (typeof window === "undefined") return;
    try {
      if (readStoredMute()) return;
      const audio = new window.Audio(soundUrl("/sounds/game-start.mp3"));
      audio.preload = "auto";
      audioRef.current = audio;
    } catch (err) {
      /* Priming is best-effort. */
    }
  }, []);

  const queue = useCallback((matchID) => {
    markGameStartTransition({ matchID });
  }, []);

  return { prime, queue };
};

function useViewportWidth() {
  const [width, setWidth] = useState(0);

  useBrowserLayoutEffect(() => {
    const updateWidth = () => setWidth(window.innerWidth);
    updateWidth();
    window.addEventListener("resize", updateWidth);
    return () => window.removeEventListener("resize", updateWidth);
  }, []);

  return width;
}

function FullBoardLayer({
  pieceState,
  reservedHeight,
  centerYOffset = 0,
  boardRef,
  placementLayerRef,
  placementRoadLayerRef,
  onBoardMeasuredChange,
}) {
  return (
    <div className="pointer-events-none absolute inset-0 z-0 select-none">
      <React.Suspense fallback={null}>
        <LazyHomeDemoBoard
          pieceState={pieceState}
          reservedHeight={reservedHeight}
          centerYOffset={centerYOffset}
          boardRef={boardRef}
          placementLayerRef={placementLayerRef}
          placementRoadLayerRef={placementRoadLayerRef}
          onBoardMeasuredChange={onBoardMeasuredChange}
        />
      </React.Suspense>
    </div>
  );
}

function HomeTableSurface({
  pieceState,
  boardLayout,
  boardRef,
  placementLayerRef,
  placementRoadLayerRef,
  isBoardMeasured,
  onBoardMeasuredChange,
  onSelectMode,
  isBusy,
  activeActionId,
  systemActions,
  account,
  isBoardLayoutReady,
  isHomeDemoReady,
}) {
  return (
    <>
      <HomeDemoBoardPoster hidden={isBoardMeasured} />
      {isBoardLayoutReady && isHomeDemoReady ? (
        <FullBoardLayer
          pieceState={pieceState}
          {...boardLayout}
          boardRef={boardRef}
          placementLayerRef={placementLayerRef}
          placementRoadLayerRef={placementRoadLayerRef}
          onBoardMeasuredChange={onBoardMeasuredChange}
        />
      ) : null}
      <HomeTitleChrome
        account={account}
        isBusy={isBusy}
        activeActionId={activeActionId}
        systemActions={systemActions}
        onSelectMode={onSelectMode}
      />
    </>
  );
}

function HomeTableBoard({ initialAccount, initialBotOpponents }) {
  const router = useRouter();
  const gameStartSound = useGameStartSound();
  const viewportWidth = useViewportWidth();
  const isBoardLayoutReady = viewportWidth > 0;
  const boardLayout = getHomeDemoLayoutOptions(viewportWidth);
  const [pieceState, setPieceState] = useState(() => createHomeDemoPieceState());
  const [isBoardMeasured, setIsBoardMeasured] = useState(false);
  const [isHomeDemoReady, setIsHomeDemoReady] = useState(false);
  const boardRef = useRef(null);
  const placementLayerRef = useRef(null);
  const placementRoadLayerRef = useRef(null);
  const lobby = useLobbyHomeActions({
    initialAccount,
    onGameStartTransition: gameStartSound.queue,
  });
  useEffect(() => {
    if (lobby.searchState?.phase === "searching") gameStartSound.prime();
  }, [gameStartSound, lobby.searchState?.phase]);
  const accountId = lobby.account?.id;
  const initialAccountId = initialAccount?.id;
  const [refreshedOpponents, setRefreshedOpponents] = useState(null);
  const [pickerAccountId, setPickerAccountId] = useState(null);
  const [returnSnapshot] = useState(() => lastHomeOpponents);
  const seedOpponents = initialBotOpponents ?? (
    returnSnapshot && returnSnapshot.accountId === initialAccountId ? returnSnapshot.opponents : NO_OPPONENTS
  );
  const botOpponents = refreshedOpponents && refreshedOpponents.accountId === accountId
    ? refreshedOpponents.opponents
    : accountId === initialAccountId
      ? seedOpponents
      : seedOpponents.filter(({ key }) => key === SETTLEGRAPH_BOT_KEY);
  const hasLlmOpponent = botOpponents.some(({ key }) => key !== SETTLEGRAPH_BOT_KEY);

  useEffect(() => {
    setPickerAccountId(null);
    if (initialBotOpponents && accountId === initialAccountId) {
      lastHomeOpponents = { accountId, opponents: initialBotOpponents };
      return;
    }
    if (!accountId && (initialBotOpponents || !lobby.accountReady)) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch("/api/matches/bot-opponents", {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!response.ok) return;
        const { opponents } = await response.json();
        if (!controller.signal.aborted && Array.isArray(opponents)) {
          const snapshot = { accountId, opponents: accountId ? opponents : opponents.filter(({ key }) => key === SETTLEGRAPH_BOT_KEY) };
          lastHomeOpponents = snapshot;
          setRefreshedOpponents(snapshot);
        }
      } catch {
        // Keep the server-rendered native option if availability cannot be refreshed.
      }
    })();
    return () => controller.abort();
  }, [accountId, initialAccountId, initialBotOpponents, lobby.accountReady]);

  const matchAlerts = useMatchAlerts();
  const handleMatchAlertAction = (action) => {
    if (action === "enable") return matchAlerts.enable();
    if (action === "disable") return matchAlerts.disable();
    if (action === "resume") return matchAlerts.resume();
    return Promise.resolve();
  };
  const handledPlayOnlineQueryRef = useRef(false);

  useEffect(() => {
    const intent = consumePlayOnlineIntent({
      href: window.location.href,
      accountReady: lobby.accountReady && !lobby.showIdentity,
      alreadyHandled: handledPlayOnlineQueryRef.current,
    });
    handledPlayOnlineQueryRef.current = intent.handled;
    if (!intent.shouldPlay) return;

    router.replace(intent.nextHref, { scroll: false });
    lobby.actions.playOnline();
  }, [lobby.accountReady, lobby.showIdentity, lobby.actions, router]);

  const startBotDuel = (botKey) => {
    setPickerAccountId(null);
    gameStartSound.prime();
    lobby.actions.playBot(botKey);
  };

  const handleSelectMode = (mode) => {
    if (mode !== "friend" && lobby.friendLobby.creation?.error) lobby.friendLobby.dismiss();
    if (mode === "queue") {
      gameStartSound.prime();
      lobby.actions.playOnline();
      return;
    }

    if (mode === "bot-v2") {
      if (hasLlmOpponent) setPickerAccountId(accountId);
      else if (botOpponents.length) startBotDuel(botOpponents[0].key);
      return;
    }

    if (mode === "friend") {
      lobby.actions.playFriend();
    }
  };

  useEffect(() => {
    let cancelled = false;
    const loadDeferredHomepage = () => {
      void Promise.all([
        loadHomeDemoBoard(),
        loadHomeDemoEffectBridge(),
        preloadAccountDialogs(),
      ]).finally(() => {
        if (!cancelled) setIsHomeDemoReady(true);
      });
    };

    if (typeof window.requestIdleCallback === "function") {
      const idleCallbackId = window.requestIdleCallback(loadDeferredHomepage, {
        timeout: 1500,
      });
      return () => {
        cancelled = true;
        window.cancelIdleCallback?.(idleCallbackId);
      };
    }

    const timeoutId = window.setTimeout(loadDeferredHomepage, 1200);
    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
    };
  }, []);

  const friend = lobby.friendLobby;
  if (friend.creation && !friend.creation.error) {
    return <OpeningLobbyRoom creation={friend.creation} visibility="private"
      account={lobby.account} accountControl={<SiteAccountMenu account={lobby.siteAccount} />} />;
  }

  return (
    <main
      className="fixed inset-0 overflow-hidden text-ink-primary"
      style={{ background: SETTLEHEX_TABLE_BACKGROUND }}
    >
      <HomeTableSurface
        pieceState={pieceState}
        boardLayout={boardLayout}
        boardRef={boardRef}
        placementLayerRef={placementLayerRef}
        placementRoadLayerRef={placementRoadLayerRef}
        isBoardMeasured={isBoardMeasured}
        onBoardMeasuredChange={setIsBoardMeasured}
        isBusy={lobby.isBusy || Boolean(friend.creation?.pending)}
        activeActionId={lobby.searchState
          ? (lobby.searchState.phase === "searching" && !lobby.isSearchCancelPending ? "queue" : null)
          : lobby.activeActionId}
        systemActions={buildSystemActions({ botEnabled: botOpponents.length > 0 })}
        account={<SiteAccountMenu account={lobby.siteAccount} showErrors={false} />}
        isBoardLayoutReady={isBoardLayoutReady}
        isHomeDemoReady={isHomeDemoReady}
        onSelectMode={handleSelectMode}
      />
      <HomeErrorBanner
        error={friend.creation?.error || lobby.error}
        onDismiss={friend.creation?.error ? friend.dismiss : lobby.actions.dismissError}
        onRetry={friend.creation?.error && !lobby.isBusy ? friend.open : undefined}
        retrying={Boolean(friend.creation?.pending)}
      />

      <LazyDialog
        component={LazyBotOpponentDialog}
        open={pickerAccountId != null && pickerAccountId === accountId && hasLlmOpponent}
        onClose={() => setPickerAccountId(null)}
        onChoose={startBotDuel}
        opponents={botOpponents}
      />


      {isBoardLayoutReady && isHomeDemoReady ? (
        <React.Suspense fallback={null}>
          <LazyHomeDemoEffectBridge
            placementLayerRef={placementLayerRef}
            placementRoadLayerRef={placementRoadLayerRef}
            {...boardLayout}
            onPieceStateChange={setPieceState}
          />
        </React.Suspense>
      ) : null}


      <SearchingModal
        searchState={lobby.searchState}
        searchElapsedSeconds={lobby.searchElapsedSeconds}
        matchAlertDisplay={matchAlerts.display}
        matchAlertLoading={matchAlerts.loading}
        matchAlertError={matchAlerts.error}
        onMatchAlertAction={handleMatchAlertAction}
        isSearchCancelPending={lobby.isSearchCancelPending}
        onCancel={lobby.overlays.cancelSearch}
      />
    </main>
  );
}

export function HomeTableClient({ initialAccount = null, initialBotOpponents = null }) {
  return <HomeTableBoard initialAccount={initialAccount} initialBotOpponents={initialBotOpponents} />;
}
