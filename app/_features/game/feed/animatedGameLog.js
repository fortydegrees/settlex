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
