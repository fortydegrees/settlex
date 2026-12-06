/* eslint-disable @next/next/no-img-element */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  getLongestRoadLength,
  getVictoryPoints,
} from "@settlehex/game-core";
import { ResizeRegion } from "../../../ui/ResizeRegion";
import { DockCard } from "./ActionsDock/DockCard";
import { StackedResourceCount } from "../cards/StackedResourceCount";
import { AnimatedCount } from "../cards/AnimatedCount";
import { MobileDevCardButton } from "./MobileDevCardButton";
import { MobileDevCardTray } from "./MobileDevCardTray";
import { MiniDiceFace } from "./MiniDiceFace";
import { MobilePrimaryTurnButton } from "./MobilePrimaryTurnButton";
import { DiscardPresence } from "./PlayerAvatarStats";
import { getDiscardRequirement } from "../model/gameScreenCommandState";
import { useLiveTurnTimer } from "./LiveTurnTimer";
import { useLocalPlayerDockModel } from "./useLocalPlayerDockModel";
import { useLocalPlayerCommands } from "./useLocalPlayerCommands";
import { ResourceActionStrip, useResourceActionFlight } from "./ResourceActionStrip";
import { useResourceAction } from "./useResourceAction";
import { useTradeDrawer } from "./useTradeDrawer";
import { useHandDrawerHandoff } from "./useHandDrawerHandoff";
import { chooseStripKind, nextLastLiveKind } from "./actionStripChoice";
import { getPlayerColorOption, getPlayerNameHex } from "../../theme/playerColors";
import {
  RESOURCE_ICON_FILES_BY_RESOURCE,
} from "../../theme/themes";
import "../../theme/hudGlass.css";
import { ToggleButton } from "../../../ui/ToggleButton";

const RESOURCE_ORDER = Object.keys(RESOURCE_ICON_FILES_BY_RESOURCE);

const joinClassNames = (...parts) => parts.filter(Boolean).join(" ");
const mobileMetaButtonIconClassName = "h-5 w-5";

const normalizeCommandDice = (diceRoll) => {
  if (!Array.isArray(diceRoll) || diceRoll.length < 2) return null;
  const dice = diceRoll.slice(0, 2).map((value) => Number(value));
  if (dice.some((value) => !Number.isInteger(value) || value < 1 || value > 6)) {
    return null;
  }
  return dice;
};

const LogIcon = ({ className = mobileMetaButtonIconClassName } = {}) => (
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

const ChatIcon = ({ className = mobileMetaButtonIconClassName } = {}) => (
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

export const MobileMetaFeedTrigger = ({ activePanel, onOpen }) => (
  <div
    className="mobile-command-row__feed-trigger grid h-[3.85rem] grid-cols-2 overflow-hidden border max-[380px]:h-[3.25rem]"
    data-mobile-meta-feed-trigger="true"
    data-allow-interaction="true"
  >
    <ToggleButton
      className="settlehex-mobile-feed-control flex items-center justify-center border-r"
      onPressedChange={() => onOpen?.("log")}
      disabled={!onOpen}
      aria-label="Open game log"
      pressed={activePanel === "log"}
    >
      <LogIcon />
    </ToggleButton>
    <ToggleButton
      className="settlehex-mobile-feed-control flex items-center justify-center"
      onPressedChange={() => onOpen?.("chat")}
      disabled={!onOpen}
      aria-label="Open chat"
      pressed={activePanel === "chat"}
    >
      <ChatIcon />
    </ToggleButton>
  </div>
);

const MobileCommandTimerBox = ({
  timerSnapshot,
  showTimer,
  statusType,
  statusKind,
}) => {
  const { timerText, isLowTimerAlertActive } = useLiveTurnTimer({
    timerSnapshot,
    enabled: showTimer,
    statusType,
    statusKind,
  });
  const hasTimerText = showTimer && Boolean(timerText);
  const displayTimerText = hasTimerText ? timerText : "--:--";

  return (
    <div
      className={joinClassNames(
        "mobile-command-row__timer flex h-[3.85rem] min-w-0 items-center justify-center border px-ui-2 text-center type-hud-timer tabular-nums max-[380px]:h-[3.25rem] max-[380px]:type-hud-timer-compact",
        hasTimerText
          ? "mobile-command-row__timer--available"
          : "mobile-command-row__timer--unavailable",
        hasTimerText && isLowTimerAlertActive
          ? "mobile-command-row__timer--low"
          : null
      )}
      data-mobile-command-timer="true"
      data-mobile-command-timer-visible={hasTimerText ? "true" : "false"}
      aria-label={hasTimerText ? `Timer ${timerText}` : "Timer unavailable"}
    >
      {displayTimerText}
    </div>
  );
};

const MobileStatChip = ({ id, iconSrc, label, value, isAwarded }) => (
  <span
    id={id}
    className="flex min-w-[2.95rem] items-center justify-start gap-ui-0.5"
    aria-label={`${label}: ${value}`}
  >
    <img
      src={iconSrc}
      alt=""
      className="h-5 w-5 object-contain drop-shadow-[0_1px_1px_rgba(15,23,42,0.36)]"
      draggable={false}
    />
    <AnimatedCount
      value={value}
      className={`w-5 text-center drop-shadow-[0_1.2px_1.2px_rgba(0,0,0,0.8)] ${
        isAwarded ? "type-hud-award-earned text-ink-hud-award" : "type-hud-award text-ink-hud-on-glass"
      }`}
      ariaLabel={`${label}: ${value}`}
    />
  </span>
);


export function MobilePlayerCockpit({
  setPlayerAction,
  buildPickup,
  setBuildPickup,
  effectsBus = null,
  bgioProps,
  player,
  presence,
  onTradeClick,
  onDevCardPurchaseStart,
  devCardDisplayRef,
  displayDevCards,
  keepDevCardShellMounted,
  vpDisplayOverride,
  knightDisplayOverride,
  turnRole = null,
  turnStatusLines = null,
  statusType,
  gameStatus,
  activePlayerName,
  canRoll,
  onRollDice = bgioProps.moves.rollDice,
  canEnd,
  timerSnapshot,
  themeId,
  activeMobileMetaPanel = null,
  onMobileMetaPanelOpen,
  showTurnControls = true,
  diceRoll = null,
  readOnly = false,
  replayStatusText = "Replay",
  resourceAction = null,
  tradeAction = null,
}) {
  const { G, ctx, moves } = bgioProps;
  const clientPlayerID = bgioProps.playerID;
  const [isDevTrayOpen, setIsDevTrayOpen] = useState(false);
  const devCardButtonRef = useRef(null);
  const setDevCardButtonNode = useCallback((node) => {
    devCardButtonRef.current = node;
    if (typeof devCardDisplayRef === "function") devCardDisplayRef(node);
    else if (devCardDisplayRef) devCardDisplayRef.current = node;
  }, [devCardDisplayRef]);
  const emitHaptic = useCallback(
    (payload) => {
      const name = typeof payload === "string" ? payload : payload?.name;
      if (!name) return;
      effectsBus?.emit({ type: "haptic", payload: { name } });
    },
    [effectsBus]
  );

  const { startBuildPickup, startDevCardPurchaseReveal } = useLocalPlayerCommands({
    G,
    player,
    moves,
    setPlayerAction,
    setBuildPickup,
    onDevCardPurchaseStart,
    readOnly,
  });

  const {
    activeDevCardType,
    canQuickTradeResource,
    devPlayableCountsByType,
    dynamicActions,
    endTurnEnabled,
    handleResourceClick,
    isOverLimit,
    resourceCounts,
    rollEnabled,
    turnControlMode,
    visibleDevCards,
  } = useLocalPlayerDockModel({
    G,
    ctx,
    player,
    clientPlayerID,
    buildPickup,
    displayDevCards,
    keepDevCardShellMounted,
    onTradeClick,
    onBuildAction: startBuildPickup,
    onDevCardPurchase: startDevCardPurchaseReveal,
    canRoll,
    canEnd,
    themeId,
    readOnly,
  });

  const showPrimaryAction = !readOnly && turnControlMode !== "inactive";
  const showCommandRow = showTurnControls;
  const hasVisibleDevCards = visibleDevCards.length > 0;
  const showMobileDevCardButton =
    hasVisibleDevCards || Boolean(keepDevCardShellMounted);
  const mobileActions = useMemo(
    () =>
      dynamicActions.map((action) => {
        if (!action) return null;
        return {
          ...action,
          action: (args) => {
            emitHaptic({ name: "ui:action:press" });
            action.action?.(args);
          }
        };
      }),
    [dynamicActions, emitHaptic]
  );
  const passiveCommandDice =
    showPrimaryAction || (!readOnly && statusType !== "thinking")
      ? null
      : normalizeCommandDice(diceRoll);
  const passiveCommandLabel =
    readOnly ? replayStatusText : gameStatus?.title ??
    (activePlayerName != null ? `${activePlayerName}'s turn` : "Waiting");
  const passiveOwnerLine = !readOnly ? turnStatusLines?.owner ?? null : null;
  const passiveStepLine = passiveOwnerLine ? turnStatusLines?.step?.text ?? null : null;
  const seatHex = getPlayerNameHex(player.color) ?? "#64748b";
  const avatarColor = player.color
    ? getPlayerColorOption(player.color).gradient
    : "from-slate-500 to-slate-800";
  const currentRoadLength = useMemo(
    () =>
      G.core && G.coreTopology
        ? getLongestRoadLength(G.core, G.coreTopology, player.id)
        : 0,
    [G.core, G.coreTopology, player.id]
  );
  const currentArmySize =
    knightDisplayOverride?.knightsPlayed ?? player.knightsPlayed ?? 0;
  const hasLongestRoad = G.core?.awards?.longestRoadOwnerId === player.id;
  const displayedLargestArmyOwnerId =
    knightDisplayOverride?.largestArmyOwnerId ?? G.core?.awards?.largestArmyOwnerId;
  const hasLargestArmy = displayedLargestArmyOwnerId === player.id;
  const mobileVpDisplay = useMemo(
    () =>
      vpDisplayOverride?.totalPoints ??
      (G.core ? getVictoryPoints(G.core, player.id) : 0),
    [G.core, player.id, vpDisplayOverride?.totalPoints]
  );
  const isSeatWarning =
    presence?.status === "disconnected" || presence?.status === "idle";
  const { flightLayer, playFlight, captureDiscardSlots, captureTradeSlots } = useResourceActionFlight(themeId);
  const { current: liveResourceAction, lastAction } = useResourceAction({
    action: readOnly ? null : resourceAction,
    core: G.core, hand: player.resources, playFlight, captureDiscardSlots,
  });
  const discard = liveResourceAction?.kind === "discard" ? liveResourceAction : null;
  const { current: liveTrade, lastAction: lastTrade } = useTradeDrawer({
    action: readOnly || liveResourceAction ? null : tradeAction,
    core: G.core,
    coreTopology: G.coreTopology,
    log: G.gameLog,
    hand: player.resources,
    playerId: player.id,
    playFlight,
    captureTradeSlots,
  });
  const tradeOpen = Boolean(liveTrade);
  const { handDrawer, motionRef } = useHandDrawerHandoff(liveResourceAction?.kind ?? liveTrade?.kind);
  const lastLiveKind = useRef(null);
  lastLiveKind.current = nextLastLiveKind(lastLiveKind.current, { trade: tradeOpen, resource: Boolean(liveResourceAction) });
  const stripKind = chooseStripKind({ trade: tradeOpen, resource: Boolean(liveResourceAction), lastKind: lastLiveKind.current });
  const tradeGiven = (resource) => liveTrade.trade.give.filter((card) => card === resource).length;
  const danger = isOverLimit && (!discard || discard.selecting);
  const canOpenDevTray = hasVisibleDevCards && !liveResourceAction && !tradeOpen;
  const { discardCount } = getDiscardRequirement({ coreTurn: G.core?.turn, playerID: player.id, player });

  useEffect(() => {
    if (!canOpenDevTray) {
      setIsDevTrayOpen(false);
    }
  }, [canOpenDevTray]);

  const handleDevTrayToggle = useCallback(() => {
    // A resource drawer keeps the development-card tray shut.
    if (!canOpenDevTray) return;
    emitHaptic({ name: "ui:tray:toggle" });
    setIsDevTrayOpen((current) => !current);
  }, [canOpenDevTray, emitHaptic]);

  const handleDevTrayClose = useCallback(() => {
    devCardButtonRef.current?.focus();
    setIsDevTrayOpen(false);
  }, []);

  const handleMobileDevCardPlay = useCallback(
    (cardType) => {
      if (readOnly) return;
      emitHaptic({ name: "ui:action:press" });
      moves.playDevCardStart(cardType);
      setIsDevTrayOpen(false);
    },
    [emitHaptic, moves, readOnly]
  );

  const handleMobileResourceClick = useCallback(
    (resource) => {
      emitHaptic({ name: "ui:action:press" });
      if (discard) discard.pick(resource);
      else if (liveTrade) liveTrade.give(resource);
      else handleResourceClick(resource);
    },
    [emitHaptic, handleResourceClick, discard, liveTrade]
  );

  return (
    <div className="mobile-player-cockpit-shell pointer-events-none fixed inset-x-0 bottom-0 z-40 px-ui-3 pb-[calc(0.6rem+env(safe-area-inset-bottom))] lg:hidden">
      {readOnly && <DiscardPresence count={discardCount} above hidden={isSeatWarning} />}
      <div className="pointer-events-auto mx-auto flex w-full max-w-[28rem] flex-col gap-ui-2">
        <div
          className="mobile-player-cockpit flex flex-col"
          data-mobile-player-cockpit="true"
          data-hand-drawer={handDrawer}
          data-allow-interaction="true"
        >
          <div
            inert={Boolean(handDrawer)}
            data-open={!handDrawer}
            className={`resource-action-dock relative flex h-[3.15rem] items-end justify-center gap-ui-4 overflow-visible ${
              isDevTrayOpen
                ? "z-[70] -mb-ui-5"
                : "z-20 -mb-ui-5"
            }`}
            data-mobile-action-dock={isDevTrayOpen ? "dev-tray-open" : "closed"}
          >
            {mobileActions.filter(Boolean).map((action) => (
              <DockCard key={action.name} action={action} />
            ))}
          </div>

          <div
            className={`mobile-player-inventory relative flex min-w-0 flex-col border px-ui-2.5 pb-ui-2.5 pt-ui-5 settlehex-ui-motion-feedback ${
              danger
                ? "mobile-player-inventory--danger"
                : ""
            }`}
            style={{ "--seat-colour": seatHex }}
            data-turn-role={turnRole ?? undefined}
            data-mobile-inventory-tone={danger ? "danger" : "default"}
            data-discard-selecting={discard?.selecting || undefined}
            data-trade-selecting={tradeOpen || undefined}
          >
            {!readOnly && (
              <ResourceActionStrip
                current={stripKind === "trade" ? liveTrade : liveResourceAction}
                lastAction={stripKind === "trade" ? lastTrade : lastAction}
                themeId={themeId}
                playFlight={playFlight}
                motionRef={motionRef}
                dockAvailable={!handDrawer}
              />
            )}
            <div ref={flightLayer} className="resource-action-flight-layer" aria-hidden="true" />

            <ResizeRegion data-mobile-devcard-expander={isDevTrayOpen && hasVisibleDevCards ? "open" : "closed"}>
              {isDevTrayOpen && hasVisibleDevCards ? <div className="pb-ui-1">
                  <MobileDevCardTray
                    cards={visibleDevCards}
                    playableCountsByType={devPlayableCountsByType}
                    activeCardType={activeDevCardType}
                    readOnly={readOnly}
                    onPlayCard={readOnly ? undefined : handleMobileDevCardPlay}
                    onClose={handleDevTrayClose}
                  />
              </div> : null}
            </ResizeRegion>

            <div className="flex w-full min-w-0 items-center gap-ui-1.5 min-[400px]:gap-ui-2.5">
            <div className="relative flex shrink-0 items-center">
              <div
                className={`mobile-player-avatar relative flex h-[3.65rem] w-[3.65rem] items-center justify-center bg-gradient-to-t settlehex-hud-avatar-compact-glyph ring-2 ${
                  isSeatWarning ? "seat-disconnected-avatar" : ""
                } ${
                  danger
                    ? "mobile-player-avatar--danger"
                    : ""
                } ${avatarColor}`}
                data-mobile-avatar-tone={danger ? "danger" : "default"}
              >
                {player.emoji || "🤠"}
                <span className="mobile-player-vp-badge absolute left-0 top-0 z-10 flex h-5 min-w-5 -translate-x-[35%] -translate-y-1/2 transform items-center justify-center rounded-pill border px-ui-1 type-hud-vp-mobile">
                  <AnimatedCount
                    value={mobileVpDisplay}
                    className="player-vp-count"
                  />
                </span>
                {isSeatWarning ? (
                  <span className="absolute bottom-1 right-1 text-[0.9rem] leading-none">
                    ⚠️
                  </span>
                ) : null}
              </div>
            </div>

            <div className="mobile-player-awards flex shrink-0 flex-col gap-ui-1 pr-ui-0">
              <MobileStatChip
                id={`p${player.id}-longest-road`}
                iconSrc="/svgs/icon_longest_road.svg"
                label="Longest road"
                value={currentRoadLength}
                isAwarded={hasLongestRoad}
              />
              <MobileStatChip
                id={`p${player.id}-largest-army`}
                iconSrc="/svgs/icon_largest_army.svg"
                label="Largest army"
                value={currentArmySize}
                isAwarded={hasLargestArmy}
              />
            </div>

            <span
              className="mobile-player-divider -ml-ui-1 h-10 w-px shrink-0 rounded-pill"
              aria-hidden={true}
            />

            <div
              id={`p${player.id}-resources`}
              className="flex min-w-0 flex-1 items-end justify-around gap-ui-0 min-[400px]:gap-ui-0.5"
            >
              {RESOURCE_ORDER.map((resource) => (
                <StackedResourceCount
                  key={resource}
                  playerId={player.id}
                  resource={resource}
                  count={discard?.selecting
                    ? discard.remaining(resource)
                    : (resourceCounts[resource] ?? 0) - (liveTrade?.selecting ? tradeGiven(resource) : 0)}
                  discardControl={discard?.selecting ? { enabled: discard.canPick(resource) } : undefined}
                  canQuickTrade={!liveResourceAction && !tradeOpen && canQuickTradeResource(resource)}
                  tradeControl={tradeOpen ? {
                    enabled: liveTrade.canGive(resource),
                    rate: liveTrade.rates[resource],
                    delta: liveTrade.deltas[resource] ?? 0,
                  } : undefined}
                  onResourceClick={handleMobileResourceClick}
                  themeId={themeId}
                />
              ))}
            </div>

            <ResizeRegion axis="width" inert={Boolean(liveResourceAction)}>
            {showMobileDevCardButton && !discard ? (
              <MobileDevCardButton
                cards={visibleDevCards}
                playerId={player.id}
                playableCountsByType={devPlayableCountsByType}
                isOpen={isDevTrayOpen}
                onToggle={handleDevTrayToggle}
                containerRef={setDevCardButtonNode}
                forceMount={Boolean(keepDevCardShellMounted)}
              />
            ) : null}
            </ResizeRegion>
            </div>

          </div>

        </div>

        {showCommandRow ? (
          <div
            className="grid grid-cols-[5.75rem_minmax(0,1fr)_4rem] gap-ui-1.5 min-[400px]:grid-cols-[6.25rem_minmax(0,1fr)_4rem] min-[400px]:gap-ui-2"
            data-mobile-command-row="true"
          >
            <MobileMetaFeedTrigger
              activePanel={activeMobileMetaPanel}
              onOpen={onMobileMetaPanelOpen}
            />
            {showPrimaryAction ? (
              <MobilePrimaryTurnButton
                mode={turnControlMode}
                canRoll={rollEnabled}
                canEnd={endTurnEnabled}
                onHaptic={emitHaptic}
                onRoll={
                  !readOnly && rollEnabled ? onRollDice : undefined
                }
                onEndTurn={
                  !readOnly && endTurnEnabled
                    ? () => {
                        setPlayerAction(null);
                        setBuildPickup(null);
                        moves.endTurn();
                      }
                    : undefined
                }
              />
            ) : (
              <div
                className={joinClassNames(
                  "mobile-command-row__status settlehex-ui-motion-arrive flex h-[3.85rem] min-w-0 items-center justify-center border px-ui-3 text-center type-hud-status max-[380px]:h-[3.25rem] max-[380px]:type-hud-status-compact",
                  readOnly && "col-span-2"
                )}
                data-mobile-command-status="true"
                data-allow-interaction="true"
              >
                <span className="flex min-w-0 max-w-full items-center justify-center gap-ui-2 drop-shadow-[0_1px_1px_rgba(15,23,42,0.45)]">
                  {passiveOwnerLine ? (
                    <span
                      className="mobile-command-row__turn-lines flex min-w-0 flex-col items-center"
                      data-turn-owner={passiveOwnerLine.isViewer ? "viewer" : "other"}
                      style={passiveOwnerLine.colourHex ? { "--turn-owner-colour": passiveOwnerLine.colourHex } : undefined}
                    >
                      <span className="mobile-command-row__turn-owner flex min-w-0 max-w-full items-center gap-ui-1 type-hud-presence">
                        <span className="mobile-command-row__turn-dot" aria-hidden="true" />
                        <span className="truncate">{passiveOwnerLine.text}</span>
                      </span>
                      <span className="min-w-0 max-w-full truncate">
                        {passiveStepLine ?? passiveCommandLabel}
                      </span>
                    </span>
                  ) : (
                    <span className="min-w-0 overflow-hidden whitespace-normal [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:2]">
                      {passiveCommandLabel}
                    </span>
                  )}
                  {passiveCommandDice ? (
                    <>
                      <span className="sr-only">
                        {` / Rolled ${passiveCommandDice[0]} and ${passiveCommandDice[1]}`}
                      </span>
                      <span
                        className="inline-flex shrink-0 items-center gap-ui-1"
                        aria-hidden="true"
                      >
                        {passiveCommandDice.map((die, index) => (
                          <MiniDiceFace
                            key={`${die}-${index}`}
                            value={die}
                            className="h-6 w-6"
                            aria-hidden="true"
                          />
                        ))}
                      </span>
                    </>
                  ) : null}
                </span>
              </div>
            )}
            {!readOnly && <MobileCommandTimerBox
              timerSnapshot={timerSnapshot}
              showTimer={gameStatus?.showTimer !== false}
              statusType={statusType}
              statusKind={gameStatus?.kind}
            />}
          </div>
        ) : (
          <div className="w-[5.75rem] min-[400px]:w-[6.25rem]">
            <MobileMetaFeedTrigger
              activePanel={activeMobileMetaPanel}
              onOpen={onMobileMetaPanelOpen}
            />
          </div>
        )}
      </div>
    </div>
  );
}
