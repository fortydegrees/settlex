import { getLongestRoadResult } from "@settlehex/game-core";
import { appendGameLog } from "../log/gameLog.js";
import { getAwardOwners } from "./devCardPresentation.js";

const getPlayerRoadIds = (core, playerId) =>
  Object.entries(core?.roadsByEdgeId ?? {})
    .filter(([, ownerId]) => String(ownerId) === String(playerId))
    .map(([edgeId]) => edgeId);

const getLongestRoadAwardRoadIds = (G, playerId) => {
  if (G?.core && G?.coreTopology) {
    const result = getLongestRoadResult(G.core, G.coreTopology, playerId);
    if (result.edgeIds.length > 0) {
      return result.edgeIds;
    }
  }
  return getPlayerRoadIds(G?.core, playerId);
};

export const logAwardChanges = (G, ctx, previousAwards, options, effects) => {
  if (!previousAwards) return;
  const currentAwards = getAwardOwners(G?.core);
  const changes = [
    {
      awardType: "longestRoad",
      previousOwnerId: previousAwards.longestRoadOwnerId,
      nextOwnerId: currentAwards.longestRoadOwnerId
    },
    {
      awardType: "largestArmy",
      previousOwnerId: previousAwards.largestArmyOwnerId,
      nextOwnerId: currentAwards.largestArmyOwnerId
    }
  ];

  changes.forEach(({ awardType, previousOwnerId, nextOwnerId }) => {
    if (nextOwnerId === previousOwnerId) return;
    if (nextOwnerId == null) {
      if (previousOwnerId != null) effects?.awardLost?.({ awardType, previousOwnerId });
      return;
    }

    appendGameLog(G, ctx, {
      type: `award:${awardType}`,
      actorId: nextOwnerId,
      data: previousOwnerId ? { previousOwnerId } : {},
      forced: options?.forced
    });
    const isLongestRoad = awardType === "longestRoad";
    const effectType = isLongestRoad ? "longest-road" : "largest-army";
    effects?.awardClaimed?.({
      effectId: `award:${effectType}:${nextOwnerId}:turn-${ctx?.turn ?? "unknown"}`,
      awardType,
      playerId: nextOwnerId,
      previousOwnerId: previousOwnerId ?? null,
      roadIds: isLongestRoad ? getLongestRoadAwardRoadIds(G, nextOwnerId) : [],
      forced: Boolean(options?.forced)
    });
  });
};
