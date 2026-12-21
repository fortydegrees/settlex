"use client";

import { LazyDialog } from "../../ui/LazyDialog";

import { useRouter } from "next/navigation";
import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { prepareOpeningSound, queueMatchOpening } from "../matches/room/matchOpening";
import { useMatchOpening } from "../matches/room/MatchOpeningProvider";
import { MatchDeparture } from "./MatchDeparture";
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

const useHomeMatchOpening = (demoRef) => {
  const opening = useMatchOpening();
  return useCallback((matchID, colors, source) => {
    const { measured, pieceState } = demoRef.current;
    queueMatchOpening(opening, matchID, (
      <MatchDeparture key={matchID} colors={colors} title={source === "bot" ? "Game starting" : "Match found"}>
        {options => measured
          ? <FullBoardLayer pieceState={pieceState} {...options} />
          : <HomeDemoBoardPoster />}
      </MatchDeparture>
    ));
  }, [demoRef, opening]);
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
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 select-none">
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
  accountStatus,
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
        accountStatus={accountStatus}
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
  const demoRef = useRef(null);
  const queue = useHomeMatchOpening(demoRef);
  const viewportWidth = useViewportWidth();
  const isBoardLayoutReady = viewportWidth > 0;
  const boardLayout = getHomeDemoLayoutOptions(viewportWidth);
  const [pieceState, setPieceState] = useState(() => createHomeDemoPieceState());
  const [isBoardMeasured, setIsBoardMeasured] = useState(false);
  const [isHomeDemoReady, setIsHomeDemoReady] = useState(false);
  // Keep the callback stable through demo moves so matchmaking polls aren't restarted.
  useBrowserLayoutEffect(() => {
    demoRef.current = { measured: isBoardMeasured, pieceState };
  }, [isBoardMeasured, pieceState]);
  const boardRef = useRef(null);
  const placementLayerRef = useRef(null);
  const placementRoadLayerRef = useRef(null);
  const lobby = useLobbyHomeActions({
    initialAccount,
    onGameStartTransition: queue,
  });
  useEffect(() => {
    if (lobby.searchState?.phase === "searching") void prepareOpeningSound();
  }, [lobby.searchState?.phase]);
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
  }, [accountId]);

  useEffect(() => {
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

  // A postgame link opens the existing chooser. The URL alone must never
  // create a game or choose an opponent for the player.
  useEffect(() => {
    if (!lobby.accountReady || lobby.showIdentity || !botOpponents.length) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get("chooseBot") !== "1" || url.searchParams.has("playOnline")) return;
    url.searchParams.delete("chooseBot");
    router.replace(`${url.pathname}${url.search}${url.hash}`, { scroll: false });
    setPickerAccountId(accountId ?? "guest");
  }, [lobby.accountReady, lobby.showIdentity, botOpponents.length, accountId, router]);

  const startBotDuel = (botKey) => {
    setPickerAccountId(null);
    void prepareOpeningSound();
    lobby.actions.playBot(botKey);
  };

  const handleSelectMode = (mode) => {
    if (mode !== "friend" && lobby.friendLobby.creation?.error) lobby.friendLobby.dismiss();
    if (mode === "queue") {
      void prepareOpeningSound();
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
        accountStatus={lobby.account?.status}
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
        open={pickerAccountId === (accountId ?? "guest") && botOpponents.length > 0}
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
        playerColor={lobby.account?.avatarColor}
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
