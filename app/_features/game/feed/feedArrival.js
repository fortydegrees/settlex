// A single appended live row gets one cue. Loading/seeking/replacing history does not.
export function getFeedArrivalKey(previousKeys, nextKeys, enabled = true) {
  if (!enabled || previousKeys == null || nextKeys.length !== previousKeys.length + 1) return null;
  if (!previousKeys.every((key, index) => key === nextKeys[index])) return null;
  const key = nextKeys[nextKeys.length - 1];
  return previousKeys.includes(key) ? null : key;
}

// Log effects can release several outcomes in one update, including rows
// held temporarily ahead of an already visible aside.
export function getGameLogArrivalKeys(previousKeys, nextKeys, enabled = true) {
  if (!enabled || nextKeys.length <= previousKeys.length) return [];
  if (!previousKeys.length) return nextKeys.length === 1 ? nextKeys : [];
  if (previousKeys[0] !== nextKeys[0]) return [];

  const previousSet = new Set(previousKeys);
  const arrivals = [];
  let previousIndex = 0;
  for (const key of nextKeys) {
    if (key === previousKeys[previousIndex]) previousIndex += 1;
    else if (previousSet.has(key)) return [];
    else arrivals.push(key);
  }
  return previousIndex === previousKeys.length ? arrivals : [];
}
