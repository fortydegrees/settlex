import {
  DEV_CARD_CHOICE_STAGE,
  ROAD_BUILDING_STAGE,
  isChoiceDevCardType,
} from "../../../../lib/game-runtime/moves/devCardFlow";

const buildResignableActivePlayers = (playerIds, stageAssignments) => {
  const entries = Object.entries(stageAssignments ?? {});
  if (entries.length === 0) {
    return null;
  }

  const activePlayers = {};
  for (const playerId of playerIds ?? []) {
    activePlayers[String(playerId)] = null;
  }

  for (const [playerId, stage] of entries) {
    activePlayers[String(playerId)] = stage;
  }

  return activePlayers;
};

export const buildSandboxActivePlayers = (G, ctx) => {
  const playerIds = G?.core?.players?.map(String) ?? [];
  // Opening placement uses boardgame.io's snake order.
  const owner = G?.core?.phase === "placement" ? ctx?.currentPlayer : null;
  const currentPlayerId = String(owner ?? G?.core?.turn?.currentPlayerId ?? "");

  if (!currentPlayerId || playerIds.length === 0) {
    return null;
  }

  if (G?.core?.phase === "placement") {
    const hasRoadTargets = (G?.valids?.edges?.length ?? 0) > 0;
    const pendingRoadNodeId =
      G?.core?.pendingRoadFromNodeIdByPlayer?.[currentPlayerId];
    const stage =
      hasRoadTargets || pendingRoadNodeId != null ? "road" : "settlement";

    return buildResignableActivePlayers(playerIds, {
      [currentPlayerId]: stage
    });
  }

  if (G?.core?.phase !== "normal") {
    return null;
  }

  const turnPhase = G?.core?.turn?.phase;
  if (turnPhase === "robberDiscard") {
    const pendingDiscards = G?.core?.turn?.pendingDiscards ?? [];
    if (pendingDiscards.length > 0) {
      return buildResignableActivePlayers(
        playerIds,
        pendingDiscards.reduce((acc, playerId) => {
          acc[String(playerId)] = "robberDiscard";
          return acc;
        }, {})
      );
    }

    return buildResignableActivePlayers(playerIds, {
      [currentPlayerId]: "robberDiscard"
    });
  }

  if (turnPhase === "robberMove") {
    return buildResignableActivePlayers(playerIds, {
      [currentPlayerId]: "moveRobber"
    });
  }

  const devPlay = G.devCardPlay;
  if (devPlay && String(devPlay.playerId) === currentPlayerId) {
    if (isChoiceDevCardType(devPlay.type)) {
      return buildResignableActivePlayers(playerIds, { [currentPlayerId]: DEV_CARD_CHOICE_STAGE });
    }
    if (devPlay.type === "roadBuilding" && devPlay.pendingRoads > 0) {
      return buildResignableActivePlayers(playerIds, { [currentPlayerId]: ROAD_BUILDING_STAGE });
    }
  }

  return buildResignableActivePlayers(playerIds, {
    [currentPlayerId]: turnPhase === "postRoll" ? "postRoll" : "preRoll"
  });
};

export const serializeActivePlayers = (activePlayers) =>
  JSON.stringify(
    Object.entries(activePlayers ?? {}).sort(([left], [right]) =>
      String(left).localeCompare(String(right))
    )
  );
