// Server snapshots contain plain JSON. An event can be corrected or masked
// under the same ID, so reuse it only when the whole payload still matches.
const sameValue = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);

function reuseEntries(previous, entries) {
  if (!previous || !entries || previous === entries) return entries;
  let unchanged = entries.length === previous.length;
  const next = entries.map((entry, index) => {
    if (sameValue(previous[index], entry)) return previous[index];
    unchanged = false;
    return entry;
  });
  return unchanged ? previous : next;
}

export function reuseLiveFeedSnapshot(previous, next) {
  if (!previous) return next;
  const { entries, boardTiles, logPlayerMap } = next;
  return {
    entries: reuseEntries(previous.entries, entries),
    boardTiles: sameValue(previous.boardTiles, boardTiles) ? previous.boardTiles : boardTiles,
    logPlayerMap: sameValue(previous.logPlayerMap, logPlayerMap) ? previous.logPlayerMap : logPlayerMap,
  };
}
