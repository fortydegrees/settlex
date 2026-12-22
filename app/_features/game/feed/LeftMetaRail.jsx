import React, { useCallback, useEffect, useMemo, useState } from "react";
import { reuseLiveFeedSnapshot } from "./liveFeedSnapshot";
import { GameLogPanel } from "./GameLogPanel";
import { ChatPanel } from "./ChatPanel";
import { isReplayChatUnavailable } from "./chatMessages";
import { useChatDraft } from "./useChatDraft";
import { DesktopFeedStack } from "./DesktopFeedStack";

let mobileMetaDrawerPromise;
const loadMobileMetaDrawer = () =>
  (mobileMetaDrawerPromise ??= import("./MobileMetaDrawer"));
const LazyMobileMetaDrawer = React.lazy(() =>
  loadMobileMetaDrawer().then((module) => ({
    default: module.MobileMetaDrawer,
  }))
);

const panelIds = new Set(["log", "chat"]);

const mobileButtonIconClassName = "h-6 w-6 drop-shadow-[0_1px_0_rgba(255,255,255,0.22)]";
const desktopFeedPanelClassName =
  "flex h-full min-h-0 flex-col overflow-hidden bg-transparent select-text";
const desktopFeedHeaderClassName = "sr-only";
const mobileFeedContentPanelClassName =
  "flex h-full min-h-0 flex-col overflow-hidden bg-transparent select-text";

const normalizePanelId = (panelId) =>
  typeof panelId === "string" && panelIds.has(panelId) ? panelId : null;

const LogIcon = ({ className = mobileButtonIconClassName } = {}) => (
  <svg
    viewBox="0 0 24 24"
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M8 7h9" />
    <path d="M8 12h9" />
    <path d="M8 17h9" />
    <circle cx="5" cy="7" r="1" />
    <circle cx="5" cy="12" r="1" />
    <circle cx="5" cy="17" r="1" />
  </svg>
);

const ChatIcon = ({ className = mobileButtonIconClassName } = {}) => (
  <svg
    viewBox="0 0 24 24"
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M6.5 7.5h11a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H11l-4.5 3v-3H6.5a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2Z" />
  </svg>
);

const EMPTY_CHAT_MESSAGES = [];

const buildMetaPanels = ({
  entries,
  boardTiles,
  phase,
  currentPlayerId,
  currentTurn,
  activeEntryKey,
  onEntrySelect,
  seekIndexByKey,
  logArrivalMode,
  logPlayerMap,
  themeId,
  playerID,
  chatMessages,
  chatDisabled,
  sendChatMessage,
  draft,
  onDraftChange,
}) => [
  {
    id: "log",
    side: "left",
    shortLabel: "Log",
    label: "Game Log",
    ariaLabel: "Toggle game log panel",
    icon: <LogIcon />,
    defaultOpenDesktop: true,
    renderDesktop: (open) => (
      <GameLogPanel
        desktopFeed
        arrivalMode={logArrivalMode}
        entries={entries}
        boardTiles={boardTiles}
        phase={phase}
        currentPlayerId={currentPlayerId}
        currentTurn={currentTurn}
        activeEntryKey={open ? activeEntryKey : null}
        onEntrySelect={onEntrySelect}
        seekIndexByKey={seekIndexByKey}
        playerMap={logPlayerMap}
        themeId={themeId}
        rootClassName="h-full w-full"
        panelClassName={desktopFeedPanelClassName}
        headerClassName={desktopFeedHeaderClassName}
      />
    ),
    renderMobile: (active) => (
      <GameLogPanel
        showArrivals={active}
        arrivalMode={logArrivalMode}
        entries={entries}
        boardTiles={boardTiles}
        phase={phase}
        currentPlayerId={currentPlayerId}
        currentTurn={currentTurn}
        activeEntryKey={activeEntryKey}
        onEntrySelect={onEntrySelect}
        seekIndexByKey={seekIndexByKey}
        playerMap={logPlayerMap}
        themeId={themeId}
        rootClassName="h-full w-full"
        panelClassName={mobileFeedContentPanelClassName}
        headerClassName="sr-only"
      />
    ),
  },
  {
    id: "chat",
    disabled: chatDisabled,
    side: "left",
    shortLabel: "Chat",
    label: "Chat",
    ariaLabel: "Toggle chat panel",
    icon: <ChatIcon />,
    defaultOpenDesktop: true,
    renderDesktop: () => (
      <ChatPanel
        desktopFeed
        arrivalMode={logArrivalMode}
        playerID={playerID}
        playerMap={logPlayerMap}
        themeId={themeId}
        chatMessages={chatMessages}
        sendChatMessage={sendChatMessage}
        draft={draft}
        onDraftChange={onDraftChange}
        rootClassName="h-full w-full"
        panelClassName={desktopFeedPanelClassName}
        headerClassName={desktopFeedHeaderClassName}
      />
    ),
    renderMobile: (active) => (
      <ChatPanel
        showArrivals={active}
        arrivalMode={logArrivalMode}
        playerID={playerID}
        playerMap={logPlayerMap}
        themeId={themeId}
        chatMessages={chatMessages}
        sendChatMessage={sendChatMessage}
        draft={draft}
        onDraftChange={onDraftChange}
        rootClassName="h-full w-full"
        panelClassName={mobileFeedContentPanelClassName}
        headerClassName="sr-only"
      />
    ),
  },
];

const DesktopMetaDockComponent = ({
  hudScale,
  overlay = false,
  entries = [],
  activeEntryKey = null,
  onEntrySelect,
  seekIndexByKey,
  logArrivalMode,
  logPlayerMap = {},
  themeId,
  playerID,
  bgioProps,
  draft,
  onDraftChange,
  logContext = bgioProps?.ctx,
  boardTiles = bgioProps?.G?.tiles,
  initialOpenPanels,
}) => {
  const chatMessages = bgioProps?.chatMessages ?? EMPTY_CHAT_MESSAGES;
  const chatDisabled = isReplayChatUnavailable(bgioProps);
  const sendChatMessage = bgioProps?.sendChatMessage;
  const panels = useMemo(
    () =>
      buildMetaPanels({
        entries,
        boardTiles,
        phase: logContext?.phase,
        currentPlayerId: logContext?.gameover ? null : logContext?.currentPlayer,
        currentTurn: logContext?.turn,
        activeEntryKey,
        onEntrySelect,
        seekIndexByKey,
        logArrivalMode,
        logPlayerMap,
        themeId,
        playerID,
        chatMessages,
        chatDisabled,
        sendChatMessage,
        draft,
        onDraftChange,
      }),
    [
      entries,
      boardTiles,
      logContext?.phase,
      logContext?.currentPlayer,
      logContext?.turn,
      logContext?.gameover,
      activeEntryKey,
      onEntrySelect,
      seekIndexByKey,
      logArrivalMode,
      logPlayerMap,
      themeId,
      playerID,
      chatMessages,
      chatDisabled,
      sendChatMessage,
      draft,
      onDraftChange,
    ]
  );
  return (
    <DesktopFeedStack
      hudScale={hudScale}
      overlay={overlay}
      key={JSON.stringify([bgioProps?.matchID, bgioProps?.isReplay ? "replay" : playerID, overlay])}
      matchID={bgioProps?.matchID}
      panels={panels}
      boardTiles={boardTiles}
      initialOpenPanels={initialOpenPanels}
      chatMessages={chatMessages}
      playerID={playerID}
      playerMap={logPlayerMap}
      live={logArrivalMode !== "quiet"}
    />
  );
};

const MobileMetaRailComponent = ({
  entries = [],
  activeEntryKey = null,
  onEntrySelect,
  seekIndexByKey,
  logArrivalMode,
  logPlayerMap = {},
  themeId,
  playerID,
  bgioProps,
  draft,
  onDraftChange,
  logContext = bgioProps?.ctx,
  boardTiles = bgioProps?.G?.tiles,
  mobileActivePanel,
  onMobileActivePanelChange,
  initialActivePanel = null,
  isPhoneLayout = false,
}) => {
  const isControlled = mobileActivePanel !== undefined;
  const [uncontrolledActivePanel, setUncontrolledActivePanel] = useState(() =>
    normalizePanelId(initialActivePanel)
  );
  const [isDrawerReady, setIsDrawerReady] = useState(false);

  useEffect(() => {
    if (isControlled) return;
    setUncontrolledActivePanel(normalizePanelId(initialActivePanel));
  }, [initialActivePanel, isControlled]);

  useEffect(() => {
    if (!isPhoneLayout) {
      setIsDrawerReady(false);
      return undefined;
    }

    let cancelled = false;
    const preloadDrawer = () => {
      void loadMobileMetaDrawer()
        .then(() => {
          if (!cancelled) setIsDrawerReady(true);
        })
        .catch(() => {});
    };

    if (typeof window.requestIdleCallback === "function") {
      const idleCallbackId = window.requestIdleCallback(preloadDrawer, {
        timeout: 2000,
      });
      return () => {
        cancelled = true;
        window.cancelIdleCallback?.(idleCallbackId);
      };
    }

    const timeoutId = window.setTimeout(preloadDrawer, 1500);
    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
    };
  }, [isPhoneLayout]);

  const chatDisabled = isReplayChatUnavailable(bgioProps);
  const requestedPanel = isControlled
    ? normalizePanelId(mobileActivePanel)
    : uncontrolledActivePanel;
  const activePanel = chatDisabled && requestedPanel === "chat" ? null : requestedPanel;

  const setActivePanel = useCallback(
    (panelId) => {
      const normalizedPanelId = normalizePanelId(panelId);
      if (typeof onMobileActivePanelChange === "function") {
        onMobileActivePanelChange(normalizedPanelId);
        return;
      }
      setUncontrolledActivePanel(normalizedPanelId);
    },
    [onMobileActivePanelChange]
  );

  const chatMessages = bgioProps?.chatMessages ?? EMPTY_CHAT_MESSAGES;
  const sendChatMessage = bgioProps?.sendChatMessage;
  const panels = useMemo(
    () =>
      buildMetaPanels({
        entries,
        boardTiles,
        phase: logContext?.phase,
        currentPlayerId: logContext?.gameover ? null : logContext?.currentPlayer,
        currentTurn: logContext?.turn,
        activeEntryKey,
        onEntrySelect,
        seekIndexByKey,
        logArrivalMode,
        logPlayerMap,
        themeId,
        playerID,
        chatMessages,
        chatDisabled,
        sendChatMessage,
        draft,
        onDraftChange,
      }),
    [
      entries,
      boardTiles,
      logContext?.phase,
      logContext?.currentPlayer,
      logContext?.turn,
      logContext?.gameover,
      activeEntryKey,
      onEntrySelect,
      seekIndexByKey,
      logArrivalMode,
      logPlayerMap,
      themeId,
      playerID,
      chatMessages,
      chatDisabled,
      sendChatMessage,
      draft,
      onDraftChange,
    ]
  );

  if (!isPhoneLayout || (!isDrawerReady && !activePanel)) return null;

  return (
    <React.Suspense
      fallback={null}
    >
      <LazyMobileMetaDrawer
        key={JSON.stringify([bgioProps?.matchID, playerID])}
        activePanel={activePanel}
        panels={panels}
        onActivePanelChange={setActivePanel}
      />
    </React.Suspense>
  );
};

export const DesktopMetaDock = React.memo(DesktopMetaDockComponent);
DesktopMetaDock.displayName = "DesktopMetaDock";

export const MobileMetaRail = React.memo(MobileMetaRailComponent);
MobileMetaRail.displayName = "MobileMetaRail";

// Reconcile only an open live feed. Replays already share event objects
// between perspectives and frames, and a closed phone drawer needs no work.
function useLiveFeedSnapshot({ entries, bgioProps, boardTiles = bgioProps?.G?.tiles,
  logPlayerMap, logArrivalMode, isPhoneLayout, mobileActivePanel }) {
  const enabled = logArrivalMode === "live" && (!isPhoneLayout || Boolean(mobileActivePanel));
  const previous = React.useRef(null);
  const snapshot = useMemo(() => enabled
    ? reuseLiveFeedSnapshot(previous.current, { entries, boardTiles, logPlayerMap })
    : null, [enabled, entries, boardTiles, logPlayerMap]);
  React.useLayoutEffect(() => { previous.current = snapshot; }, [snapshot]);
  return snapshot;
}

const LeftMetaRailComponent = (props) => {
  const snapshot = useLiveFeedSnapshot(props);
  const matchID = props.bgioProps?.matchID;
  const playerID = props.playerID;
  const [scope, setScope] = useState({ matchID, playerID });
  const [draft, onDraftChange] = useChatDraft();
  // Reset before rendering either host, including transitions through read-only
  // viewers. Returning to a previous viewer must not restore their old draft.
  if (scope.matchID !== matchID || scope.playerID !== playerID) {
    setScope({ matchID, playerID });
    onDraftChange({ text: "" });
  }
  return props.isPhoneLayout
    ? <MobileMetaRail {...props} {...snapshot} draft={draft} onDraftChange={onDraftChange} />
    : <DesktopMetaDock {...props} {...snapshot} draft={draft} onDraftChange={onDraftChange} />;
};

export const LeftMetaRail = React.memo(LeftMetaRailComponent);
LeftMetaRail.displayName = "LeftMetaRail";
