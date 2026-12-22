/* eslint-disable @next/next/no-img-element */
import { Dock } from "./ActionsDock/Dock";
import { DockCard } from "./ActionsDock/DockCard";
import { ResizeRegion } from "../../../ui/ResizeRegion";
import { DuelDevCards } from "./DuelDevCards";
import { DevCardDisplay } from "../cards/DevCardDisplay";
import { PlayerAvatarStats } from "./PlayerAvatarStats";
import { PlayerAvatarMenu } from "../feed/PlayerChatMenu";
import { TurnControlCluster } from "./TurnControlCluster";
import { ResourceHand } from "../cards/ResourceHand";
import { ResourceDisplayContext } from "./resourceDisplay";
import React, { useCallback, useEffect } from "react";
import { RollReadyPair } from "./RollReadyPair";
import { Die, TURN_DIE_SIZE } from "./Die";
import { SolidDieFaces } from "./SolidDieFaces";
import { isSeatedDuel } from "../mobile-duel/mobileDuel";
import { useDicePair } from "./useDicePair";
import { getVisibleDiceRoll } from "../model/gameScreenCommandState";
import { useLocalPlayerCommands } from "./useLocalPlayerCommands";
import { useLocalPlayerDockModel } from "./useLocalPlayerDockModel";
import { ResourceActionStrip, useResourceActionFlight } from "./ResourceActionStrip";
import { useResourceAction } from "./useResourceAction";
import { useTradeDrawer } from "./useTradeDrawer";
import { useHandDrawerHandoff } from "./useHandDrawerHandoff";
import { chooseStripKind, nextLastLiveKind } from "./actionStripChoice";
import "../../theme/hudGlass.css";

const HAND_CARD_WIDTH = 46;

function duelFeed(hand) {
  return hand?.closest("[data-desktop-duel]")?.querySelector("[data-meta-left-rail-shell]");
}

export const PlayerActionContainer = ({
  effectsBus = null,
  setPlayerAction,
  buildPickup,
  setBuildPickup,
  bgioProps,
  player,
  presence,
  onTradeClick,
  onDevCardPlayStart,
  onDevCardPurchaseStart,
  devCardDisplayRef,
  displayDevCards,
  incomingDevCard,
  purchaseBusy,
  keepDevCardShellMounted,
  vpDisplayOverride,
  knightDisplayOverride,
  turnRole = null,
  turnTimer = null,
  turnStatusLines = null,
  diceSeat = "self",
  diceTone = "fresh",
  statusType,
  gameStatus,
  canRoll,
  onRollDice = bgioProps.moves.rollDice,
  onEndTurn = bgioProps.moves.endTurn,
  canEnd,
  timerSnapshot,
  themeId,
  desktopFeedReady = false,
  hudScale = 1,
  showTurnControls = true,
  layoutOffsetX = 0,
  readOnly = false,
  replayStatusText = null,
  resourceAction = null,
  tradeAction = null,
  pendingPayout,
}) => {
  const { G, ctx, moves } = bgioProps;
  const CardDisplay = !readOnly && isSeatedDuel(bgioProps) ? DuelDevCards : DevCardDisplay;
  const resourceDisplay = React.useContext(ResourceDisplayContext);

  const { startBuildPickup, startDevCardPlay, startDevCardPurchaseReveal } = useLocalPlayerCommands({
    G,
    player,
    moves,
    setPlayerAction,
    setBuildPickup,
    onDevCardPlayStart,
    onDevCardPurchaseStart,
    readOnly,
  });

  const [firstDieProps, secondDieProps] = useDicePair({
    effectsBus, initialFaces: G.diceRoll, enabled: showTurnControls
  });
  const clientPlayerID = bgioProps.playerID;
  const isMe = clientPlayerID === player.id;
  const playerHudRef = React.useRef(null);
  const localResourceRailRef = React.useRef(null);
  const [localDockAnchorStyle, setLocalDockAnchorStyle] = React.useState(null);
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
    showDevCardBay,
    turnControlMode,
    visibleDevCards,
  } = useLocalPlayerDockModel({
    G,
    ctx,
    player,
    pendingPayout: tradeAction || resourceAction ? null : pendingPayout,
    clientPlayerID,
    buildPickup,
    displayDevCards,
    keepDevCardShellMounted,
    purchaseBusy,
    onTradeClick,
    onBuildAction: startBuildPickup,
    onDevCardPurchase: startDevCardPurchaseReveal,
    canRoll,
    canEnd,
    themeId,
    readOnly,
  });
  const isSeatWarning =
    presence?.status === "disconnected" || presence?.status === "idle";
  const { flightLayer, playFlight, queueGiveFlights, captureDiscardSlots, captureTradeSlots } = useResourceActionFlight(themeId, hudScale);
  const { current: liveResourceAction, lastAction } = useResourceAction({
    action: readOnly ? null : resourceAction,
    core: G.core,
    hand: player.resources,
    playFlight,
    captureDiscardSlots,
  });
  const { current: liveTrade, lastAction: lastTrade } = useTradeDrawer({
    action: readOnly || liveResourceAction ? null : tradeAction,
    core: G.core,
    coreTopology: G.coreTopology,
    log: G.gameLog,
    hand: player.resources,
    playerId: player.id,
    queueGiveFlights,
    captureTradeSlots,
  });
  const tradeOpen = Boolean(liveTrade);
  const [devTrayOpen, setDevTrayOpen] = React.useState(false);
  const devTrayRequested = devTrayOpen && showDevCardBay && CardDisplay === DuelDevCards;
  const { handDrawer, motionRef } = useHandDrawerHandoff(
    liveResourceAction?.kind ?? liveTrade?.kind ?? (devTrayRequested ? "development" : undefined)
  );
  const devTray = handDrawer === "development";
  const lastLiveKind = React.useRef(null);
  lastLiveKind.current = nextLastLiveKind(lastLiveKind.current, { trade: tradeOpen, resource: Boolean(liveResourceAction) });
  const stripKind = chooseStripKind({ trade: tradeOpen, resource: Boolean(liveResourceAction), lastKind: lastLiveKind.current });
  const discardSelecting = liveResourceAction?.kind === "discard" && liveResourceAction.selecting;
  const discardComplete = liveResourceAction?.kind === "discard" && !liveResourceAction.selecting;

  const updateLocalDockAnchor = useCallback(() => {
    const hudNode = playerHudRef.current;
    const railNode = localResourceRailRef.current;
    if (!hudNode || !railNode) {
      setLocalDockAnchorStyle(null);
      return;
    }

    const hudRect = hudNode.getBoundingClientRect();
    const railRect = railNode.getBoundingClientRect();
    // The hand can move left when development stacks arrive. Reserve the
    // live feed width for the drawer, including a player's custom resize.
    const feed = desktopFeedReady && duelFeed(hudNode);
    const nextStyle = {
      feedRight: feed ? Math.ceil((feed.getBoundingClientRect().right - hudRect.left) / hudScale) : 0,
      left: Math.round((railRect.left - hudRect.left) / hudScale),
      width: Math.round(railRect.width / hudScale),
    };

    setLocalDockAnchorStyle((currentStyle) => {
      if (
        currentStyle?.left === nextStyle.left &&
        currentStyle?.width === nextStyle.width &&
        currentStyle?.feedRight === nextStyle.feedRight
      ) {
        return currentStyle;
      }
      return nextStyle;
    });
  }, [desktopFeedReady, hudScale]);

  useEffect(() => {
    updateLocalDockAnchor();
  }, [
    resourceCounts,
    showDevCardBay,
    updateLocalDockAnchor,
    visibleDevCards.length,
  ]);

  // The feed mounts after the first viewport measurement. Subscribe again
  // at that point, and include the grid for resizes that only move the hand.
  React.useLayoutEffect(() => {
    updateLocalDockAnchor();

    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(updateLocalDockAnchor)
        : null;
    const feed = desktopFeedReady && duelFeed(playerHudRef.current);
    if (feed) observer?.observe(feed);
    if (playerHudRef.current?.parentElement) observer?.observe(playerHudRef.current.parentElement);
    if (playerHudRef.current) observer?.observe(playerHudRef.current);
    if (localResourceRailRef.current) observer?.observe(localResourceRailRef.current);

    window.addEventListener("resize", updateLocalDockAnchor);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", updateLocalDockAnchor);
    };
  }, [desktopFeedReady, updateLocalDockAnchor]);

  const localDockStyle = localDockAnchorStyle
    ? {
        left: `${localDockAnchorStyle.left}px`,
        width: `${localDockAnchorStyle.width}px`,
      }
    : {
        left: 0,
        visibility: "hidden",
        width: 0,
      };

  // WebKit can paint the inner faces of a translucent 3D die over its pips.
  // Keep the existing roll and use the same projected faces as compact duels.
  const faceRenderer = !readOnly && isSeatedDuel(bgioProps) &&
    globalThis.CSS?.supports?.("-webkit-backdrop-filter", "blur(1px)") ? SolidDieFaces : undefined;
  const rollContent = readOnly && !getVisibleDiceRoll(G) ? null : (
    <>
      {!readOnly && turnControlMode === "roll" && <RollReadyPair />}
      <Die {...(readOnly ? { face: G.diceRoll[0] } : firstDieProps)} dieSize={TURN_DIE_SIZE} faceRenderer={faceRenderer} />
      <Die {...(readOnly ? { face: G.diceRoll[1] } : secondDieProps)} dieSize={TURN_DIE_SIZE} faceRenderer={faceRenderer} />
    </>
  );
  const handleEndTurn = useCallback(() => {
    if (readOnly || !endTurnEnabled) return;
    setPlayerAction(null);
    setBuildPickup(null);
    onEndTurn();
  }, [endTurnEnabled, onEndTurn, readOnly, setBuildPickup, setPlayerAction]);

  return (
    <div className="fixed bottom-ui-4 left-0 right-0 pointer-events-none px-ui-4" data-player-action-hud={readOnly ? "replay" : "live"}
      data-resource-display={resourceDisplay} data-hand-drawer={handDrawer}>
      <div className="player-action-layout relative flex items-end">
        <div
          ref={playerHudRef}
          data-discard-selecting={discardSelecting || undefined}
          data-trade-selecting={tradeOpen || undefined}
          className="player-action-hand absolute left-1/2 bottom-0 flex items-end pointer-events-auto -translate-x-1/2"
          style={{
            "--feed-right": `${localDockAnchorStyle?.feedRight ?? 0}px`,
            "--resource-rail-center": localDockAnchorStyle
              ? `${localDockAnchorStyle.left + localDockAnchorStyle.width / 2}px`
              : undefined,
            left: layoutOffsetX
              ? `calc(50% + ${Math.round(layoutOffsetX)}px)`
              : undefined,
          }}
          data-allow-interaction="true"
        >
          {/* Avatar + centered dock */}
          <PlayerAvatarStats
            player={player}
            avatarMenu={!readOnly && <PlayerAvatarMenu player={player} />}
            presence={presence}
            core={G.core}
            coreTopology={G.coreTopology}
            isMe={isMe}
            turnRole={turnRole}
            turnTimer={turnTimer}
            vpDisplayOverride={vpDisplayOverride}
            knightDisplayOverride={knightDisplayOverride}
            statsPanelClassName={
              !isSeatWarning && isOverLimit && !discardComplete ? "settlehex-hud-glass--danger" : ""
            }
            showStatsPanelNameplate={false}
            statsPanelChildrenClassName="flex min-w-0 flex-1 items-center justify-start gap-x-ui-3"
            statsPanelChildren={
              <>
                <div
                  ref={localResourceRailRef}
                  id={`p${player.id}-resources`}
                  className="player-resource-rail relative flex h-20 items-end pl-ui-4 pr-ui-3"
                >
                  <div className="mb-ui-4 flex self-end">
                    <ResourceHand readOnly={readOnly} playerId={player.id} themeId={themeId}
                      cardWidth={HAND_CARD_WIDTH}
                      counts={resourceCounts} incoming={pendingPayout?.resources}
                      action={liveResourceAction} trade={liveTrade} canQuickTrade={canQuickTradeResource}
                      onResourceClick={discardSelecting ? liveResourceAction.pick : tradeOpen ? liveTrade.give : handleResourceClick} />
                  </div>
                </div>
                <ResizeRegion axis="width" className="player-action-dev-bay" inert={Boolean(liveResourceAction)}>
                  {showDevCardBay && (
                    <>
                      <span
                        className="settlehex-hud-divider ml-ui-0 mr-ui-4 mb-ui-3 h-14 w-px shrink-0 rounded-pill"
                        aria-hidden={true}
                      />
                      <CardDisplay
                        expanded={devTrayOpen}
                        setExpanded={setDevTrayOpen}
                        trayMotionRef={devTray ? motionRef : null}
                        drawerBusy={Boolean((handDrawer && !devTray) || buildPickup || purchaseBusy)}
                        cards={visibleDevCards}
                        incomingCard={incomingDevCard}
                        cardWidth={HAND_CARD_WIDTH}
                        playerId={player.id}
                        playableCountsByType={devPlayableCountsByType}
                        readOnly={readOnly}
                        onPlayCard={readOnly ? undefined : startDevCardPlay}
                        activeCardType={activeDevCardType}
                        containerRef={devCardDisplayRef}
                        forceMount={Boolean(keepDevCardShellMounted)}
                        embedded={true}
                      />
                    </>
                  )}
                </ResizeRegion>
              </>
            }
          />
          <div
            className="absolute bottom-0 h-20 pointer-events-none"
            style={localDockStyle}
          >
            <div
              className="resource-action-dock resource-action-build"
              data-open={!handDrawer}
              inert={Boolean(handDrawer)}
            >
              <Dock>
                {dynamicActions.map((action, index) =>
                  action ? (
                    <DockCard key={action.name ?? index} action={action} />
                  ) : (
                    <span key={`empty-${index}`} />
                  )
                )}
              </Dock>
            </div>
          </div>
          {!readOnly && (
            <ResourceActionStrip
              current={stripKind === "trade" ? liveTrade : liveResourceAction}
              lastAction={stripKind === "trade" ? lastTrade : lastAction}
              themeId={themeId}
              playFlight={playFlight}
              motionRef={devTray ? null : motionRef}
              dockAvailable={!handDrawer}
            />
          )}
          <div ref={flightLayer} className="resource-action-flight-layer" aria-hidden="true" />
        </div>

        <div className="player-action-turn-controls pointer-events-none flex-1 flex items-end justify-end self-end pr-0">
          {showTurnControls ? (
            <TurnControlCluster
              hudScale={hudScale}
              mode={readOnly ? "replay" : turnControlMode}
              statusText={readOnly ? replayStatusText : discardSelecting ? "Discard" : gameStatus?.title}
              statusLines={turnStatusLines}
              diceSeat={diceSeat}
              diceTone={readOnly ? "stale" : diceTone}
              timerSnapshot={readOnly ? null : timerSnapshot}
              showTimer={readOnly ? false : gameStatus?.showTimer !== false}
              timerStatusType={statusType}
              timerStatusKind={gameStatus?.kind}
              rollContent={rollContent}
              onRoll={!readOnly && rollEnabled ? onRollDice : undefined}
              onEndTurn={!readOnly && endTurnEnabled ? handleEndTurn : undefined}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
};
