export function getPointBreakdown(core, playerId) {
  const id = String(playerId);
  const points = {
    settlements: 0,
    cities: 0,
    longestRoad: String(core?.awards?.longestRoadOwnerId) === id ? 2 : 0,
    largestArmy: String(core?.awards?.largestArmyOwnerId) === id ? 2 : 0,
    victoryCards: (core?.playerStateById?.[id]?.devCards ?? []).filter((card) => card === "victoryPoint").length,
  };
  for (const building of Object.values(core?.buildingsByNodeId ?? {})) {
    if (String(building?.ownerId) !== id) continue;
    if (building.type === "settlement") points.settlements += 1;
    if (building.type === "city") points.cities += 2;
  }
  return points;
}
