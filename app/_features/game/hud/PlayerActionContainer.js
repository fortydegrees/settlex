/* eslint-disable @next/next/no-img-element */
import { Dock } from "./ActionsDock/Dock";
import { DockCard } from "./ActionsDock/DockCard";
import { ResizeRegion } from "../../../ui/ResizeRegion";
import { DevCardDisplay } from "../cards/DevCardDisplay";
import { PlayerAvatarStats } from "./PlayerAvatarStats";
import { PlayerAvatarMenu } from "../feed/PlayerChatMenu";
import { TurnControlCluster } from "./TurnControlCluster";
import { CardIcon } from "../cards/CardIcon";
import { getBadgeClasses } from "../cards/CardStackStyles";
import React, { useCallback, useEffect } from "react";
import { RollReadyPair } from "./RollReadyPair";
import { Die, useDie } from "./Die";
import { getVisibleDiceRoll } from "../model/gameScreenCommandState";
import { buildDiceAnimationPair } from "./diceAnimationPlan";
import { useEffectListener } from "bgio-effects/react";
import { useLocalPlayerCommands } from "./useLocalPlayerCommands";
import { useLocalPlayerDockModel } from "./useLocalPlayerDockModel";
import { ResourceActionStrip, useResourceActionFlight } from "./ResourceActionStrip";
import { useResourceAction } from "./useResourceAction";
import { useTradeDrawer } from "./useTradeDrawer";
import { useHandDrawerHandoff } from "./useHandDrawerHandoff";
import { chooseStripKind, nextLastLiveKind } from "./actionStripChoice";
import "../../theme/hudGlass.css";
import {
  RESOURCE_ICON_FILES_BY_RESOURCE,
} from "../../theme/themes";

const FALLBACK_DICE_ROLL_MS = 1000;
const FALLBACK_DICE_SLOWDOWN_START_MS = 400;

export const PlayerActionContainer = ({
  effectsBus = null,
  setPlayerAction,
  buildPickup,
  setBuildPickup,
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
  showTurnControls = true,
  layoutOffsetX = 0,
  readOnly = false,
  replayStatusText = null,
  resourceAction = null,
  tradeAction = null,
  pendingPayout,
}) => {
  const { G, ctx, moves } = bgioProps;
  const SHOW_PLAYER_HAND_BADGES = false;

  const { startBuildPickup, startDevCardPurchaseReveal } = useLocalPlayerCommands({
    G,
    player,
    moves,
    setPlayerAction,
    setBuildPickup,
    onDevCardPurchaseStart,
    readOnly,
  });

  const [firstDieProps, rollTo] = useDie(G.diceRoll[0]);
  const [secondDieProps, rollTo2] = useDie(G.diceRoll[1]);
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
    totalResources,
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
  const { flightLayer, playFlight, captureDiscardSlots, captureTradeSlots } = useResourceActionFlight(themeId);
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
    playFlight,
    captureTradeSlots,
  });
  const tradeOpen = Boolean(liveTrade);
  const { handDrawer, motionRef } = useHandDrawerHandoff(liveResourceAction?.kind ?? liveTrade?.kind);
  const lastLiveKind = React.useRef(null);
  lastLiveKind.current = nextLastLiveKind(lastLiveKind.current, { trade: tradeOpen, resource: Boolean(liveResourceAction) });
  const stripKind = chooseStripKind({ trade: tradeOpen, resource: Boolean(liveResourceAction), lastKind: lastLiveKind.current });
  const tradeGiven = (resource) => liveTrade.trade.give.filter((card) => card === resource).length;
  const discardSelecting = liveResourceAction?.kind === "discard" && liveResourceAction.selecting;
  const discardComplete = liveResourceAction?.kind === "discard" && !liveResourceAction.selecting;

  const playDiceRoll = useCallback(
    ({ dice, timeline = {}, onComplete }) => {
      if (!showTurnControls || !Array.isArray(dice) || dice.length < 2) {
        onComplete?.();
        return;
      }
      const [firstDieAnimation, secondDieAnimation] = buildDiceAnimationPair({
        dice,
        timeline
      });
      let diceInMotion = 2;
      const onSettled = () => {
        diceInMotion -= 1;
        if (diceInMotion === 0) onComplete?.();
      };
      rollTo(firstDieAnimation, onSettled);
      rollTo2(secondDieAnimation, onSettled);
    },
    [rollTo, rollTo2, showTurnControls]
  );

  useEffect(() => {
    if (!effectsBus) return undefined;
    return effectsBus.on("dice:roll:timeline", (event) => {
      playDiceRoll({
        dice: event.payload?.dice,
        timeline: event.payload?.timeline,
        onComplete: event.onComplete
      });
    });
  }, [effectsBus, playDiceRoll]);

  const updateLocalDockAnchor = useCallback(() => {
    const hudNode = playerHudRef.current;
    const railNode = localResourceRailRef.current;
    if (!hudNode || !railNode) {
      setLocalDockAnchorStyle(null);
      return;
    }

    const hudRect = hudNode.getBoundingClientRect();
    const railRect = railNode.getBoundingClientRect();
    const nextStyle = {
      left: Math.round(railRect.left - hudRect.left),
      width: Math.round(railRect.width),
    };

    setLocalDockAnchorStyle((currentStyle) => {
      if (
        currentStyle?.left === nextStyle.left &&
        currentStyle?.width === nextStyle.width
      ) {
        return currentStyle;
      }
      return nextStyle;
    });
  }, []);

  useEffect(() => {
    updateLocalDockAnchor();
  }, [
    resourceCounts,
    showDevCardBay,
    updateLocalDockAnchor,
    visibleDevCards.length,
  ]);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;

    updateLocalDockAnchor();

    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(updateLocalDockAnchor)
        : null;
    if (playerHudRef.current) observer?.observe(playerHudRef.current);
    if (localResourceRailRef.current) observer?.observe(localResourceRailRef.current);

    window.addEventListener("resize", updateLocalDockAnchor);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", updateLocalDockAnchor);
    };
  }, [updateLocalDockAnchor]);

  // dice roll animation
  useEffectListener(
    "roll",
    (dice) => {
      if (effectsBus) return;
      playDiceRoll({
        dice,
        timeline: {
          rollMs: FALLBACK_DICE_ROLL_MS,
          slowdownStartMs: FALLBACK_DICE_SLOWDOWN_START_MS
        }
      });
    },
    [effectsBus, playDiceRoll]
  );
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

  const rollContent = readOnly && !getVisibleDiceRoll(G) ? null : (
    <>
      {!readOnly && turnControlMode === "roll" && <RollReadyPair />}
      <Die {...(readOnly ? { face: G.diceRoll[0] } : firstDieProps)} dieSize="3.15rem" />
      <Die {...(readOnly ? { face: G.diceRoll[1] } : secondDieProps)} dieSize="3.15rem" />
    </>
  );
  const handleEndTurn = useCallback(() => {
    if (readOnly || !endTurnEnabled) return;
    setPlayerAction(null);
    setBuildPickup(null);
    onEndTurn();
  }, [endTurnEnabled, onEndTurn, readOnly, setBuildPickup, setPlayerAction]);

  return (
    <div className="fixed bottom-ui-4 left-0 right-0 pointer-events-none px-ui-4" data-player-action-hud={readOnly ? "replay" : "live"} data-hand-drawer={handDrawer}>
      <div className="player-action-layout relative flex items-end">
        <div
          ref={playerHudRef}
          data-discard-selecting={discardSelecting || undefined}
          data-trade-selecting={tradeOpen || undefined}
          className="player-action-hand absolute left-1/2 bottom-0 flex items-end pointer-events-auto -translate-x-1/2"
          style={{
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
                    {Object.keys(RESOURCE_ICON_FILES_BY_RESOURCE).map((resource) => {
                      const canQuickTrade = !liveResourceAction && !tradeOpen && canQuickTradeResource(resource);
                      return (
                        <CardIcon
                          resourceCount={discardSelecting
                            ? liveResourceAction.remaining(resource)
                            : (resourceCounts[resource] ?? 0) - (liveTrade?.selecting ? tradeGiven(resource) : 0)}
                          key={resource}
                          resource={resource}
                          isLast={resource === Object.keys(RESOURCE_ICON_FILES_BY_RESOURCE).at(-1)}
                          player={player.id}
                          discardControl={discardSelecting ? { enabled: liveResourceAction.canPick(resource) } : undefined}
                          tradeControl={tradeOpen ? {
                            enabled: liveTrade.canGive(resource),
                            rate: liveTrade.rates[resource],
                            delta: liveTrade.deltas[resource] ?? 0,
                          } : undefined}
                          onResourceClick={
                            discardSelecting
                              ? liveResourceAction.pick
                              : tradeOpen ? liveTrade.give : canQuickTrade ? handleResourceClick : null
                          }
                          themeId={themeId}
                        />
                      );
                    })}
                  </div>
                  {SHOW_PLAYER_HAND_BADGES && (
                    <div
                      className={getBadgeClasses(
                        isOverLimit ? "danger" : "default"
                      )}
                    >
                      {totalResources}
                    </div>
                  )}
                </div>
                <ResizeRegion axis="width" className="player-action-dev-bay" inert={Boolean(liveResourceAction)}>
                  {showDevCardBay && (
                    <>
                      <span
                        className="settlehex-hud-divider ml-ui-0 mr-ui-4 mb-ui-3 h-14 w-px shrink-0 rounded-pill"
                        aria-hidden={true}
                      />
                      <DevCardDisplay
                        cards={visibleDevCards}
                        playerId={player.id}
                        playableCountsByType={devPlayableCountsByType}
                        readOnly={readOnly}
                        onPlayCard={
                          readOnly
                            ? undefined
                            : (card) => moves.playDevCardStart(card)
                        }
                        activeCardType={activeDevCardType}
                        showCountBadge={SHOW_PLAYER_HAND_BADGES}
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
          </div>
          <div ref={flightLayer} className="resource-action-flight-layer" aria-hidden="true" />
        </div>

        <div className="player-action-turn-controls pointer-events-none flex-1 flex items-end justify-end self-end pr-0">
          {showTurnControls ? (
            <TurnControlCluster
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
