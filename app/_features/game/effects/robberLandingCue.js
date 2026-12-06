// The robber landing is a table-layer sound: every viewer hears the same thud.
// When the landing blocks the viewer's own buildings, the premixed variant adds
// the low-F misfortune glyph underneath (see SOUND_DESIGN_GUIDE.md, "glyph
// pattern" and "audio urgency is personal").
export const ROBBER_LAND_CUE = "robber:land";
export const ROBBER_LAND_ON_YOU_CUE = "robber:land:you";

/**
 * Should this viewer hear the misfortune glyph for a robber landing?
 *
 * @param {object} args
 * @param {object} args.core      G.core — `buildingsByNodeId[nodeId] = { ownerId, type }`
 *                                where type is "settlement" or "city".
 * @param {object} args.topology  G.coreTopology — `tiles[i].tile = { id, nodes }`,
 *                                where `nodes` maps corner -> nodeId.
 * @param {number|string} args.tileId          Tile the robber landed on.
 * @param {string|null} args.viewerPlayerId    Who is listening (null for spectators).
 * @param {string|null} args.actorId           Who moved the robber.
 * @returns {boolean}
 */
export function isRobberLandingOnViewer({
  core,
  topology,
  tileId,
  viewerPlayerId,
  actorId
}) {
  if (viewerPlayerId == null || !core || !topology) return false;
  const tile = topology.tiles?.find(
    (entry) => String(entry?.tile?.id) === String(tileId)
  )?.tile;
  if (!tile) return false;
  const buildingsOnTile = Object.values(tile.nodes ?? {})
    .map((nodeId) => core.buildingsByNodeId?.[nodeId])
    .filter(Boolean);

  // A self-block (sometimes forced in 1v1) was your own choice, so it gets the
  // plain thud. Settlements and cities count alike: either one is blocked.
  if (actorId != null && String(actorId) === String(viewerPlayerId)) return false;
  return buildingsOnTile.some(
    (building) => String(building.ownerId) === String(viewerPlayerId)
  );
}

export function resolveRobberLandingCue(args) {
  return isRobberLandingOnViewer(args) ? ROBBER_LAND_ON_YOU_CUE : ROBBER_LAND_CUE;
}
