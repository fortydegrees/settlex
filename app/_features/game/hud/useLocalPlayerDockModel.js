import { useCallback, useMemo } from "react";
import {
  canAfford,
  canBuildCity,
  canBuildRoad,
  canBuildSettlement,
  canMaritimeTrade,
  buildableEdges,
  buildableNodes,
  getPlayableDevCardCounts,
} from "@settlehex/game-core";
import { getMaritimeTradeRateIfTradable } from "./trade";
import { getTurnControlMode } from "./turnControlMode";
import {
  getClassicSvgPath,
  getThemedSvgPath,
} from "../../theme/themes";
import { getPieceSvgFile } from "../../theme/pieceAssets.js";

export const BUILD_PICKUP_PRELAUNCH_DELAY_MS = 132;
export const DEV_CARD_PRELAUNCH_DELAY_MS = 320;

export const applyReadOnlyDockState = ({
  readOnly,
  dynamicActions,
  rollEnabled,
  endTurnEnabled,
}) => ({
  dynamicActions: readOnly
    ? dynamicActions
        .filter((action) => action && action.name !== "trade" && action.name !== "devCard")
        .map((action) => ({ ...action, enabled: false }))
    : dynamicActions,
  rollEnabled: readOnly ? false : rollEnabled,
  endTurnEnabled: readOnly ? false : endTurnEnabled,
});

export function useLocalPlayerDockModel({
  G,
  ctx,
  player,
  pendingPayout,
  clientPlayerID,
  buildPickup,
  displayDevCards,
  keepDevCardShellMounted,
  purchaseBusy = false,
  onTradeClick,
  onBuildAction,
  onDevCardPurchase,
  canRoll,
  canEnd,
  themeId,
  readOnly = false,
}) {
  const stage = ctx?.activePlayers?.[player.id];
  const isDevStage = stage === "preRoll" || stage === "postRoll";
  const devPlayActive = G.devCardPlay && G.devCardPlay.playerId === player.id;
  const canStartDev =
    !readOnly &&
    !purchaseBusy &&
    clientPlayerID === player.id &&
    ctx.currentPlayer === player.id &&
    isDevStage &&
    !devPlayActive;
  const activeDevCardType = devPlayActive ? G.devCardPlay.type : null;
  const pieceColor = player.color ?? "red";

  const devPlayableCountsByType = useMemo(() => {
    if (!G.core || !player?.devCards || !canStartDev) return {};
    return getPlayableDevCardCounts(G.core, player.id, G.coreTopology);
  }, [G.core, G.coreTopology, player?.devCards, player.id, canStartDev]);

  // Only the displayed totals wait for the flight. Commands use the confirmed hand.
  const resourceCounts = useMemo(() => {
    const counts = {};
    for (const resource of player.resources ?? []) {
      counts[resource] = (counts[resource] ?? 0) + 1;
    }
    if (pendingPayout) {
      for (const [resource, incoming] of Object.entries(pendingPayout.resources)) {
        counts[resource] = Math.max(0, (counts[resource] ?? 0) - incoming);
      }
    }
    return counts;
  }, [player.resources, pendingPayout]);

  const actionAvailability = useMemo(() => {
    const disabled = {
      trade: false,
      road: false,
      settlement: false,
      city: false,
      devCard: false,
    };

    if (ctx.currentPlayer !== player.id.toString()) return disabled;
    if (ctx.activePlayers?.[player.id] !== "postRoll") return disabled;
    if (!G.core) return disabled;

    const canBuildRoadNow =
      canBuildRoad(G.core, player.id).ok &&
      buildableEdges(G.core, G.coreTopology, player.id, {
        initialPlacement: false,
      }).length > 0;
    const canBuildSettlementNow =
      canBuildSettlement(G.core, player.id).ok &&
      buildableNodes(G.core, G.coreTopology, player.id, {
        initialPlacement: false,
      }).length > 0;
    const canBuildCityNow =
      canBuildCity(G.core, player.id).ok &&
      Object.values(G.core.buildingsByNodeId).some(
        (building) =>
          building.ownerId === player.id && building.type === "settlement"
      );
    const canBuyDevCardNow =
      !purchaseBusy &&
      G.core.devDeck.length > 0 &&
      canAfford(G.core.ruleset.buildCosts.devCard, player.resources);

    return {
      trade: canMaritimeTrade(G.core, G.coreTopology, player.id).ok,
      road: canBuildRoadNow,
      settlement: canBuildSettlementNow,
      city: canBuildCityNow,
      devCard: canBuyDevCardNow,
    };
  }, [
    G.core,
    G.coreTopology,
    ctx.activePlayers,
    ctx.currentPlayer,
    player.id,
    player.resources,
    purchaseBusy,
  ]);

  const actions = useMemo(
    () => [
      {
        name: "trade",
        // DockCard sends launch geometry; only resource quick-trade supplies a preset.
        action: () => onTradeClick?.(),
        img: getThemedSvgPath(themeId, "icon_trade.svg"),
        fallbackImg: getClassicSvgPath("icon_trade.svg"),
        count: 0,
        enabled: false,
        style: null,
      },
      {
        name: "road",
        action: ({ triggerRect, preLaunchDelayMs }) =>
          onBuildAction?.("placeRoad", triggerRect, preLaunchDelayMs),
        img: getThemedSvgPath(themeId, getPieceSvgFile("road", pieceColor)),
        fallbackImg: getClassicSvgPath(getPieceSvgFile("road", pieceColor)),
        count: player.roadsRemaining,
        enabled: false,
        style: { transform: "rotate(90deg) scale(0.9)" },
        selected: buildPickup?.pieceType === "road",
        preLaunchDelayMs: BUILD_PICKUP_PRELAUNCH_DELAY_MS,
      },
      {
        name: "settlement",
        action: ({ triggerRect, preLaunchDelayMs }) =>
          onBuildAction?.("placeSettlement", triggerRect, preLaunchDelayMs),
        img: getThemedSvgPath(
          themeId,
          getPieceSvgFile("settlement", pieceColor)
        ),
        fallbackImg: getClassicSvgPath(
          getPieceSvgFile("settlement", pieceColor)
        ),
        count: player.settlementsRemaining,
        enabled: false,
        style: null,
        selected: buildPickup?.pieceType === "settlement",
        preLaunchDelayMs: BUILD_PICKUP_PRELAUNCH_DELAY_MS,
      },
      {
        name: "city",
        action: ({ triggerRect, preLaunchDelayMs }) =>
          onBuildAction?.("placeCity", triggerRect, preLaunchDelayMs),
        img: getThemedSvgPath(themeId, getPieceSvgFile("city", pieceColor)),
        fallbackImg: getClassicSvgPath(getPieceSvgFile("city", pieceColor)),
        count: player.citiesRemaining,
        enabled: false,
        style: null,
        selected: buildPickup?.pieceType === "city",
        preLaunchDelayMs: BUILD_PICKUP_PRELAUNCH_DELAY_MS,
      },
      {
        name: "devCard",
        action: onDevCardPurchase,
        img: getThemedSvgPath(themeId, "icon_devcard.svg"),
        fallbackImg: getClassicSvgPath("icon_devcard.svg"),
        preLaunchImg: getThemedSvgPath(themeId, "icon_devcard_emblem.svg"),
        preLaunchFallbackImg: getClassicSvgPath("icon_devcard_emblem.svg"),
        count: 0,
        enabled: false,
        style: null,
        preLaunchDelayMs: DEV_CARD_PRELAUNCH_DELAY_MS,
      },
      null,
    ],
    [
      buildPickup?.pieceType,
      onBuildAction,
      onDevCardPurchase,
      onTradeClick,
      pieceColor,
      player.citiesRemaining,
      player.roadsRemaining,
      player.settlementsRemaining,
      themeId,
    ]
  );

  const availableDynamicActions = useMemo(
    () =>
      actions.map((action) => {
        if (!action) return null;
        return {
          ...action,
          enabled: Boolean(actionAvailability[action.name]),
          // Only build pieces can be picked up; trade and dev card are never "selected".
          selected: Boolean(action.selected),
        };
      }),
    [actions, actionAvailability]
  );

  const canTradeNow = !readOnly && actionAvailability.trade;
  const canQuickTradeResource = useCallback(
    (resource) => {
      if (readOnly) return false;
      if (!onTradeClick || !canTradeNow) return false;
      return Boolean(
        getMaritimeTradeRateIfTradable({
          core: G.core,
          coreTopology: G.coreTopology,
          playerId: player.id,
          resource,
          playerResources: player.resources,
        })
      );
    },
    [
      G.core,
      G.coreTopology,
      canTradeNow,
      onTradeClick,
      player.id,
      player.resources,
      readOnly,
    ]
  );

  const handleResourceClick = useCallback(
    (resource) => {
      if (readOnly) return;
      if (!onTradeClick) return;
      if (!canTradeNow) return;

      const rate = getMaritimeTradeRateIfTradable({
        core: G.core,
        coreTopology: G.coreTopology,
        playerId: player.id,
        resource,
        playerResources: player.resources,
      });

      if (!rate) return;
      onTradeClick(resource);
    },
    [
      G.core,
      G.coreTopology,
      canTradeNow,
      onTradeClick,
      player.id,
      player.resources,
      readOnly,
    ]
  );

  const totalResources = Math.max(0, (player.resources?.length ?? 0) - (pendingPayout?.total ?? 0));
  const discardLimit = G.core?.ruleset?.discardLimit ?? 7;
  const isOverLimit = totalResources > discardLimit;
  const visibleDevCards = displayDevCards ?? player.devCards ?? [];
  const showDevCardBay =
    visibleDevCards.length > 0 || Boolean(keepDevCardShellMounted);
  const {
    dynamicActions,
    rollEnabled,
    endTurnEnabled,
  } = applyReadOnlyDockState({
    readOnly,
    dynamicActions: availableDynamicActions,
    rollEnabled: Boolean(canRoll),
    endTurnEnabled: Boolean(canEnd),
  });
  const turnControlMode = getTurnControlMode({
    canRoll: rollEnabled,
    canEnd: endTurnEnabled,
  });

  return {
    activeDevCardType,
    canQuickTradeResource,
    canTradeNow,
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
  };
}
