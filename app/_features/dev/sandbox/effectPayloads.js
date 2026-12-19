import { TileTypes } from "../../theme/gameAssets";

const SANDBOX_DEV_CARD_TYPES = new Set([
  "roadBuilding",
  "yearOfPlenty",
  "monopoly"
]);

const resolveActorId = ({ playerId, fallbackPlayerId, viewerPlayerId } = {}) =>
  String(playerId ?? fallbackPlayerId ?? viewerPlayerId ?? "0");

const resolvePhase = (phase) => (phase === "resolve" ? "resolve" : "start");

export function buildSandboxDevCardPlayPayload({
  playerId,
  fallbackPlayerId,
  viewerPlayerId,
  cardType,
  phase,
  playerViewMap = {},
  largestArmyOwnerId = null
} = {}) {
  const actorId = resolveActorId({ playerId, fallbackPlayerId, viewerPlayerId });
  const resolvedCardType = SANDBOX_DEV_CARD_TYPES.has(cardType)
    ? cardType
    : "knight";
  const resolvedPhase = resolvePhase(phase);
  const actor = playerViewMap[actorId];
  const previousKnightsPlayed = actor?.knightsPlayed ?? 0;
  const basePayload = {
    effectId: `dev-sandbox:${resolvedCardType}:${actorId}`,
    playerId: actorId,
    cardType: resolvedCardType,
    phase: resolvedPhase,
    debugReplay: true,
    startedFromStage: "postRoll"
  };

  if (resolvedCardType === "roadBuilding") {
    return {
      ...basePayload,
      pendingRoads: resolvedPhase === "resolve" ? 0 : 2,
      previousRoadsRemaining: actor?.roadsRemaining ?? null,
      nextRoadsRemaining: actor?.roadsRemaining ?? null
    };
  }

  if (resolvedCardType === "yearOfPlenty") {
    return {
      ...basePayload,
      resources: ["Wood", "Brick"]
    };
  }

  if (resolvedCardType === "monopoly") {
    return {
      ...basePayload,
      resource: "Wood",
      transfers: [
        {
          fromPlayerId: String(viewerPlayerId ?? "0"),
          toPlayerId: actorId,
          resource: "Wood",
          count: 2
        }
      ],
      totalTransferred: 2
    };
  }

  return {
    ...basePayload,
    previousKnightsPlayed,
    nextKnightsPlayed: previousKnightsPlayed + 1,
    previousLargestArmyOwnerId: largestArmyOwnerId ?? null,
    nextLargestArmyOwnerId: largestArmyOwnerId ?? actorId
  };
}

export function buildSandboxRobberMovePayload({
  detail = {},
  fallbackActorId,
  viewerPlayerId
} = {}) {
  return {
    effectId: `dev-sandbox:robber-move:${detail.fromTileId}:${detail.toTileId}`,
    actorId: detail.actorId ?? fallbackActorId ?? viewerPlayerId ?? "0",
    fromTileId: detail.fromTileId,
    toTileId: detail.toTileId,
    debugReplay: true,
    forced: true,
    hideSourceTile: true,
    hideDestinationTile: false
  };
}

export function buildSandboxAwardClaimPayload({
  detail = {},
  effectiveColorByPlayerId = {}
} = {}) {
  return {
    effectId: `dev-sandbox:award:${detail.awardType}:${detail.playerId}`,
    awardType: detail.awardType ?? "longestRoad",
    playerId: detail.playerId,
    previousOwnerId: detail.previousOwnerId ?? null,
    playerColorId: effectiveColorByPlayerId[detail.playerId],
    roadIds: detail.roadIds ?? [],
    debugReplay: true
  };
}

const getTileDistance = (a, b) => {
  if (!Array.isArray(a?.coordinate) || !Array.isArray(b?.coordinate)) {
    return 0;
  }
  const [aq = 0, ar = 0] = a.coordinate;
  const [bq = 0, br = 0] = b.coordinate;
  return Math.abs(aq - bq) + Math.abs(ar - br);
};

const tileTouchesPlayer = (G, entry, playerId) =>
  Object.values(entry?.tile?.nodes ?? {}).some(
    (nodeId) =>
      String(G?.core?.buildingsByNodeId?.[nodeId]?.ownerId) === String(playerId)
  );

// target "viewer": land on a tile touching the viewer's buildings (the
// misfortune-glyph landing); "away": a tile that touches none of them.
export const buildRobberMoveReplayPayload = ({ G, actorId, viewerId, target }) => {
  const landTiles = (G?.tiles ?? []).filter(
    (entry) => entry?.type === TileTypes.LAND && entry?.tile?.id != null
  );
  if (landTiles.length < 2) return null;

  const currentRobberTileId = G?.core?.robberTileId ?? landTiles[0].tile.id;
  const sourceTile =
    landTiles.find(
      (entry) => String(entry.tile.id) === String(currentRobberTileId)
    ) ?? landTiles[0];
  const destinationTile = landTiles
    .filter((entry) => String(entry.tile.id) !== String(sourceTile.tile.id))
    .filter((entry) => {
      if (target === "viewer") return tileTouchesPlayer(G, entry, viewerId);
      if (target === "away") return !tileTouchesPlayer(G, entry, viewerId);
      return true;
    })
    .sort((a, b) => getTileDistance(b, sourceTile) - getTileDistance(a, sourceTile))[0];

  if (!destinationTile) return null;

  return {
    actorId,
    fromTileId: sourceTile.tile.id,
    toTileId: destinationTile.tile.id
  };
};
