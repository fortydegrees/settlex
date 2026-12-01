import { useCallback } from "react";
import { getPublicVictoryPoints, getVictoryPoints } from "@settlehex/game-core";
import { getBuildPickupPieceType } from "./playerAction";

const copyTriggerRect = (triggerRect) => {
  if (!triggerRect) return null;
  return {
    left: triggerRect.left,
    top: triggerRect.top,
    width: triggerRect.width,
    height: triggerRect.height,
    right: triggerRect.right,
    bottom: triggerRect.bottom,
  };
};

export function useLocalPlayerCommands({
  G,
  player,
  moves,
  setPlayerAction,
  setBuildPickup,
  onDevCardPurchaseStart,
  readOnly = false,
}) {
  const startBuildPickup = useCallback(
    (playerAction, triggerRect, preLaunchDelayMs = 0) => {
      if (readOnly) return;
      const pieceType = getBuildPickupPieceType(playerAction);
      if (!pieceType) return;

      setPlayerAction(playerAction);
      setBuildPickup({
        pieceType,
        originRect: copyTriggerRect(triggerRect),
        startedAtMs: Date.now(),
        launchDelayMs: preLaunchDelayMs,
      });
    },
    [readOnly, setBuildPickup, setPlayerAction]
  );

  const startDevCardPurchaseReveal = useCallback(
    ({ triggerRect, preLaunchDelayMs = 0 } = {}) => {
      if (readOnly) return;
      const totalPoints = G.core ? getVictoryPoints(G.core, player.id) : 0;
      const publicPoints = G.core ? getPublicVictoryPoints(G.core, player.id) : 0;

      onDevCardPurchaseStart?.({
        playerId: player.id,
        triggerRect: copyTriggerRect(triggerRect),
        preLaunchDelayMs,
        beforeCards: Array.isArray(player.devCards) ? [...player.devCards] : [],
        vpSnapshot: {
          publicPoints,
          totalPoints,
        },
        startedAtMs: Date.now(),
      });
      moves.buyDevCard();
    },
    [G.core, moves, onDevCardPurchaseStart, player.devCards, player.id, readOnly]
  );

  return { startBuildPickup, startDevCardPurchaseReveal };
}
