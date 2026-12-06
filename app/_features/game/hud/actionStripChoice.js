// The hand shows one drawer at a time. When neither action is live, the one
// that was live most recently keeps the strip so its closing view plays out.
export function nextLastLiveKind(previous, { trade, resource }) {
  if (trade) return "trade";
  if (resource) return "resource";
  return previous ?? null;
}

export function chooseStripKind({ trade, resource, lastKind }) {
  if (trade) return "trade";
  if (resource) return "resource";
  return lastKind === "trade" ? "trade" : "resource";
}
