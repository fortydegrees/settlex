const payoutTypes = {
  roll: new Set(["resource:gain", "resource:shortage"]),
  "build:settlement": new Set(["resource:gain"]),
  "dev:play": new Set(["resource:gain", "dev:monopolyResult"])
};

const sameActionFollowups = new Set([
  "award:longestRoad", "award:largestArmy", "game:over", "robber:skip"
]);

// Use the same player-facing result for the flight and the held log row.
// A rerender or a second action can make a hand delta ambiguous.
export function getStealResult(entries = [], { thiefId, victimId }, viewerId) {
  const entry = entries.findLast(row => !sameActionFollowups.has(row.type));
  if (entry?.type !== "robber:steal" || thiefId == null || victimId == null ||
      String(entry.actorId) !== String(thiefId) || String(entry.data?.victimId) !== String(victimId)) return null;
  const involved = viewerId != null && (String(viewerId) === String(thiefId) || String(viewerId) === String(victimId));
  return { actionId: entry.id, visibleResource: involved ? entry.data.resource ?? null : null };
}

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

export function getVisibleGameLog(entries, pendingRows, purchase, waitingForCard = false) {
  if (pendingRows.size === 0 && !purchase && !waitingForCard) return entries;
  // Don't announce the winner in the feed while the decisive card is still
  // face down. Keep earlier purchases and changes of army ownership visible.
  if (waitingForCard) {
    let end = entries.length;
    while (end && sameActionFollowups.has(entries[end - 1].type)) end--;
    entries = entries.slice(0, end);
  }
  // The live feed can receive the receipt before the reveal effect starts.
  // Keep older buys visible, including another copy of the very same card.
  return entries.filter(entry => !pendingRows.has(entry.id) && !(
    purchase && entry.type === "dev:buy" && entry.id > purchase.afterLogId &&
    String(entry.actorId) === String(purchase.playerId)
  ));
}

// Use the log from the same frame as the hand. The live log can be ahead
// of both. A later action (especially a spend) supersedes this display hold.
export function getPendingProduction(entries = [], pendingRows) {
  if (!pendingRows.size) return {};
  const gains = {};
  for (let index = entries.length - 1; index >= 0; index--) {
    const { id, type, actorId, data } = entries[index];
    if (type === "roll" || type === "build:settlement") return gains;
    if (type === "dev:play" && (data?.cardType === "yearOfPlenty" || data?.cardType === "monopoly")) return gains;
    if (sameActionFollowups.has(type) || type === "resource:shortage" || type === "turn:end") continue;
    if (type === "robber:steal") {
      // Only the two participants see the type. Other viewers still see the
      // thief's total change when the face-down card lands.
      if (pendingRows.has(id)) {
        gains[actorId] = { resources: data?.resource ? { [data.resource]: 1 } : {}, total: 1 };
      }
      return gains;
    }
    if (type === "dev:monopolyResult") {
      if (pendingRows.has(id) && data?.resource && data.amountStolen > 0) {
        gains[actorId] = { resources: { [data.resource]: data.amountStolen }, total: data.amountStolen };
      }
      continue;
    }
    if (type !== "resource:gain") break;
    if (pendingRows.has(id) && data?.resources) {
      const resources = data.resources;
      const total = Object.values(resources).reduce((sum, count) => sum + count, 0);
      gains[actorId] = { resources, total };
    }
  }
  return {};
}
