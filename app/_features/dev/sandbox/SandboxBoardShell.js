import { useMemo, useRef, useEffect, useState } from "react";
import { GameScreenWithEffects } from "../../game/GameScreen";
import { createReactionChannel } from "../../game/reactions/reactionChannel";
import { buildSandboxMatchMetadata } from "./presets";
import { createProductionPreview } from "./productionPreview";
import "./productionPreview.css";
import { TimerManager } from "../../../../server/timers/TimerManager";
import { SandboxPanel } from "./SandboxPanel";
import { buildRobberMoveReplayPayload } from "./effectPayloads";
import {
  buildSandboxActivePlayers,
  serializeActivePlayers
} from "./activePlayers";

const buildLongestRoadAwardReplayPayload = ({
  G,
  playerId,
  previousOwnerId = null
}) => {
  const roadIds = Object.entries(G?.core?.roadsByEdgeId ?? {})
    .filter(([, ownerId]) => String(ownerId) === String(playerId))
    .map(([edgeId]) => edgeId);
  if (roadIds.length === 0) return null;

  return {
    awardType: "longestRoad",
    playerId,
    previousOwnerId,
    roadIds
  };
};

const buildLargestArmyAwardReplayPayload = ({
  playerId,
  previousOwnerId = null
}) => ({
  awardType: "largestArmy",
  playerId,
  previousOwnerId
});

// Use live timing policy, but leave the board available for inspection at expiry.
function useSandboxClock(enabled, { G, ctx, _stateID, log }) {
  const [snapshot, setSnapshot] = useState(null);
  const manager = useMemo(() => enabled ? new TimerManager({ dispatch() {} }) : null, [enabled]);

  const lastStateID = useRef(null);
  useEffect(() => () => {
    manager?.deleteMatch("dev-sandbox");
    lastStateID.current = null;
  }, [manager]);
  useEffect(() => {
    if (!manager || lastStateID.current === _stateID) return;
    lastStateID.current = _stateID;
    const state = { G, ctx, _stateID };
    manager.onState("dev-sandbox", state, log?.filter(entry => entry._stateID === _stateID - 1));
    setSnapshot(manager.getTimerSnapshot("dev-sandbox", state));
  }, [manager, G, ctx, _stateID, log]);

  return enabled ? snapshot : null;
}

export function SandboxBoardShell({
  preset,
  presets,
  viewerSeat,
  firstSeatName,
  isViewportWall = false,
  isPanelCollapsed,
  onPresetChange,
  onViewerSeatChange,
  onReset,
  onTogglePanelCollapsed,
  ...bgioProps
}) {
  const previewRoot = useRef(null);
  const [channel] = useState(() => bgioProps.reactionChannel ?? createReactionChannel("dev-sandbox"));
  const timerSnapshot = useSandboxClock(preset?.numPlayers === 2 || preset?.showTurnClock, bgioProps);
  const preview = useMemo(() => preset?.id === "production-eight"
    ? createProductionPreview(() => previewRoot.current) : null, [preset?.id]);
  useEffect(() => {
    if (!preview) return;
    const onVisibility = () => { if (document.hidden) preview.cancel(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      preview.cancel();
    };
  }, [preview]);
  const playerIds = bgioProps.G?.core?.players?.map(String) ?? [];
  const matchMetadata = buildSandboxMatchMetadata({ playerIds, colors: preset?.colors, firstSeatName });
  const moves = bgioProps.moves;
  const portClaimPlayed = useRef(false);
  const brickPort = preset?.id === "port-claim" && preset.devScenarioState.tiles.find(({ tile }) =>
    tile.direction && tile.resource === "Brick"
  );
  const claimNode = brickPort?.tile?.nodes[0];
  const canPlayClaim = claimNode != null && viewerSeat === preset.defaultViewerSeat &&
    bgioProps.ctx?.activePlayers?.[viewerSeat] === "settlement" &&
    bgioProps.G?.valids?.nodes?.includes(claimNode);
  useEffect(() => {
    if (!canPlayClaim || portClaimPlayed.current) return;
    const timer = setTimeout(() => {
      if (document.hidden) return;
      portClaimPlayed.current = true;
      moves.placeSettlement(claimNode);
    }, 450);
    return () => clearTimeout(timer);
  }, [canPlayClaim, claimNode, moves]);
  const desiredActivePlayers = buildSandboxActivePlayers(bgioProps.G, bgioProps.ctx);
  const currentActivePlayersKey = serializeActivePlayers(
    bgioProps.ctx?.activePlayers
  );
  const desiredActivePlayersKey = serializeActivePlayers(desiredActivePlayers);

  useEffect(() => {
    if (!desiredActivePlayers) {
      return;
    }
    if (currentActivePlayersKey === desiredActivePlayersKey) {
      return;
    }
    if (typeof bgioProps.events?.setActivePlayers !== "function") {
      return;
    }
    bgioProps.events.setActivePlayers({ value: desiredActivePlayers });
  }, [
    bgioProps.events,
    currentActivePlayersKey,
    desiredActivePlayers,
    desiredActivePlayersKey
  ]);

  const handleGiveResource = (resource) => {
    if (typeof moves.DEBUG_takeCardsFromBank !== "function") {
      return;
    }
    moves.DEBUG_takeCardsFromBank(viewerSeat, [resource]);
  };

  const handleGiveDevCard = (cardType) => {
    if (typeof moves.DEBUG_takeDevCards !== "function") {
      return;
    }
    moves.DEBUG_takeDevCards(viewerSeat, [cardType]);
  };

  const getSyntheticOpponentId = () =>
    playerIds.find((playerId) => String(playerId) !== String(viewerSeat)) ??
    playerIds[0] ??
    viewerSeat;

  const dispatchDevCardPlayEffect = (detail) => {
    if (typeof window === "undefined") return;
    window.dispatchEvent(
      new CustomEvent("settlehex:dev-sandbox:devcard-play", { detail })
    );
  };

  const handleOpponentDevCardPlayStart = (cardType = "knight") => {
    dispatchDevCardPlayEffect({
      playerId: getSyntheticOpponentId(),
      cardType,
      phase: "start"
    });
  };

  const handleOpponentDevCardPlayResolve = (cardType = "knight") => {
    dispatchDevCardPlayEffect({
      playerId: getSyntheticOpponentId(),
      cardType,
      phase: "resolve"
    });
  };

  const handleDevCardPlayReset = () => {
    dispatchDevCardPlayEffect({ action: "reset" });
  };

  const handleRemoteRobberMoveReplay = (target) => {
    if (typeof window === "undefined") return;
    const payload = buildRobberMoveReplayPayload({
      G: bgioProps.G,
      actorId: getSyntheticOpponentId(),
      viewerId: viewerSeat,
      target
    });
    if (!payload) return;
    window.dispatchEvent(
      new CustomEvent("settlehex:dev-sandbox:robber-move", {
        // Landing on you also steals from you, as in a real 1v1 robbery.
        detail: { ...payload, victimId: target === "viewer" ? viewerSeat : null }
      })
    );
  };

  const handleLongestRoadAwardReplay = () => {
    if (typeof window === "undefined") return;
    const payload = buildLongestRoadAwardReplayPayload({
      G: bgioProps.G,
      playerId: getSyntheticOpponentId()
    });
    if (!payload) return;
    window.dispatchEvent(
      new CustomEvent("settlehex:dev-sandbox:award-claim", {
        detail: payload
      })
    );
  };

  const handleLongestRoadTakeoverReplay = () => {
    if (typeof window === "undefined") return;
    const nextOwnerId = getSyntheticOpponentId();
    const previousOwnerId =
      playerIds.find((playerId) => String(playerId) !== String(nextOwnerId)) ??
      null;
    const payload = buildLongestRoadAwardReplayPayload({
      G: bgioProps.G,
      playerId: nextOwnerId,
      previousOwnerId
    });
    if (!payload) return;
    window.dispatchEvent(
      new CustomEvent("settlehex:dev-sandbox:award-claim", {
        detail: payload
      })
    );
  };

  const handleLargestArmyAwardReplay = () => {
    if (typeof window === "undefined") return;
    window.dispatchEvent(
      new CustomEvent("settlehex:dev-sandbox:award-claim", {
        detail: buildLargestArmyAwardReplayPayload({
          playerId: getSyntheticOpponentId()
        })
      })
    );
  };

  const handleLargestArmyTakeoverReplay = () => {
    if (typeof window === "undefined") return;
    const nextOwnerId = getSyntheticOpponentId();
    const previousOwnerId =
      playerIds.find((playerId) => String(playerId) !== String(nextOwnerId)) ??
      null;
    window.dispatchEvent(
      new CustomEvent("settlehex:dev-sandbox:award-claim", {
        detail: buildLargestArmyAwardReplayPayload({
          playerId: nextOwnerId,
          previousOwnerId
        })
      })
    );
  };

  return (
    <div ref={previewRoot} data-production-preview={preview ? "" : undefined} style={{ display: "contents" }}>
      <GameScreenWithEffects
        presentRollDistribution={preview?.present}
        {...bgioProps}
        matchID="dev-sandbox"
        reactionChannel={channel}
        sendChatMessage={payload => {
          if (payload?.reaction) channel.publish(bgioProps.playerID, payload.reaction);
          else bgioProps.sendChatMessage?.(payload);
        }}
        isConnected={true}
        isMultiplayer={false}
        timerSnapshot={timerSnapshot}
        disconnectPresence={null}
        idlePresence={null}
        matchData={matchMetadata}
        matchMetadata={matchMetadata}
      />

      {!isViewportWall ? (
        <div className={`pointer-events-none fixed right-4 z-50 w-80 max-w-[calc(100vw-2rem)] ${
          preset.id === "final-road" && isPanelCollapsed ? "top-32 max-[359px]:top-24 max-[359px]:mt-ui-2 sm:top-16" : "top-16"
        }`}>
          <SandboxPanel
            presets={presets}
            presetId={preset?.id ?? ""}
            viewerSeat={viewerSeat}
            playerIds={playerIds}
            isCollapsed={isPanelCollapsed}
            onPresetChange={onPresetChange}
            onViewerSeatChange={onViewerSeatChange}
            onReset={onReset}
            onToggleCollapsed={onTogglePanelCollapsed}
            onGiveResource={handleGiveResource}
            onGiveDevCard={handleGiveDevCard}
            onOpponentDevCardPlayStart={handleOpponentDevCardPlayStart}
            onOpponentDevCardPlayResolve={handleOpponentDevCardPlayResolve}
            onDevCardPlayReset={handleDevCardPlayReset}
            onRemoteRobberMoveReplay={handleRemoteRobberMoveReplay}
            onLongestRoadAwardReplay={handleLongestRoadAwardReplay}
            onLongestRoadTakeoverReplay={handleLongestRoadTakeoverReplay}
            onLargestArmyAwardReplay={handleLargestArmyAwardReplay}
            onLargestArmyTakeoverReplay={handleLargestArmyTakeoverReplay}
          />
        </div>
      ) : null}
    </div>
  );
}
