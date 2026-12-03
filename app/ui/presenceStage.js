// Stage machine for <Presence>: closed → entering → open → exiting → closed.
// Timings mirror the CSS tokens (reveal/resize 240ms in, exit 160ms out) with
// a little slack so the transition has finished before the stage settles.
export const PRESENCE_SETTLE_MS = { entering: 280, exiting: 200 };

export function nextPresenceStage(stage, show) {
  if (show) return stage === "closed" || stage === "exiting" ? "entering" : stage;
  return stage === "closed" ? "closed" : "exiting";
}

export function settlePresenceStage(stage) {
  if (stage === "entering") return "open";
  if (stage === "exiting") return "closed";
  return stage;
}
