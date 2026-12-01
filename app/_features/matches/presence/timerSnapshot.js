export const normalizeTimerSnapshot = (
  timerSnapshot,
  _serverTimeMs,
  receivedAtMs = Date.now()
) => {
  if (!timerSnapshot) return null;
  return { ...timerSnapshot, receivedAtMs };
};

// A push carries a duration measured on the server. Absolute device and
// server clocks can differ, so count only the local time since receipt.
export const getRemainingSinceReceipt = (duration, receivedAtMs, nowMs) =>
  Math.max(0, duration - Math.max(0, nowMs - receivedAtMs));

export const getTimerRemainingMs = (timerSnapshot, nowMs) =>
  timerSnapshot
    ? getRemainingSinceReceipt(timerSnapshot.remainingMs, timerSnapshot.receivedAtMs, nowMs)
    : null;
