const payoutTypes = {
  roll: new Set(["resource:gain", "resource:shortage"]),
  "build:settlement": new Set(["resource:gain"]),
  "dev:play": new Set(["resource:gain", "dev:monopolyResult"])
};

const sameActionFollowups = new Set([
  "award:longestRoad", "award:largestArmy", "game:over", "robber:skip"
]);

export function getActionLogRows(entries = [], actionType, cardType) {
  const payoutIds = [];
  for (let index = entries.length - 1; index >= 0; index -= 1) {
    const entry = entries[index];
    if (entry.type === actionType) {
      if (cardType && entry.data?.cardType !== cardType) return null;
      return { actionId: entry.id, payoutIds: payoutIds.reverse() };
    }
    if (payoutTypes[actionType]?.has(entry.type)) {
      payoutIds.push(entry.id);
    } else if (!sameActionFollowups.has(entry.type)) {
      break;
    }
  }
  return null;
}

export function getVisibleGameLog(entries, pendingRows) {
  if (pendingRows.size === 0) return entries;
  return entries.filter((entry) => !pendingRows.has(entry.id));
}

// Use the log from the same frame as the hand. The live log can be ahead
// of both. A later action (especially a spend) supersedes this display hold.
export function getPendingProduction(entries = [], pendingRows) {
  if (!pendingRows.size) return {};
  const gains = {};
  for (let index = entries.length - 1; index >= 0; index--) {
    const { id, type, actorId, data } = entries[index];
    if (type === "roll" || type === "build:settlement") return gains;
    if (sameActionFollowups.has(type) || type === "resource:shortage" || type === "turn:end") continue;
    if (type !== "resource:gain") break;
    if (pendingRows.has(id) && data?.resources) {
      const resources = data.resources;
      const total = Object.values(resources).reduce((sum, count) => sum + count, 0);
      gains[actorId] = { resources, total };
    }
  }
  return {};
}
