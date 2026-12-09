const MAX_CLOCK_SAMPLE_RTT_MS = 750;

export const readTimerClockMs = () => performance.now();

export function getTimerClockOffset({ serverTimeMs, sentAtMs, receivedAtMs }) {
  const roundTripMs = receivedAtMs - sentAtMs;
  if (!Number.isFinite(serverTimeMs) || !Number.isFinite(roundTripMs) ||
      roundTripMs < 0 || roundTripMs > MAX_CLOCK_SAMPLE_RTT_MS) return null;

  // The server sample was taken after the request left. Using the send time
  // gives the earliest possible local deadline, even with asymmetric latency.
  return serverTimeMs - sentAtMs;
}

export function normalizeLocalTimerSnapshot(snapshot, receivedAtMs = Date.now()) {
  return snapshot ? { ...snapshot, receivedAtMs } : null;
}

export function normalizeServerTimerSnapshot(snapshot, serverTimeMs, clockOffsetMs) {
  if (!snapshot || clockOffsetMs === null) return null;

  // Older servers send a duration and its server timestamp.
  const deadlineAtMs = snapshot.deadlineAtMs ?? serverTimeMs + snapshot.remainingMs;
  if (!Number.isFinite(deadlineAtMs)) return null;
  return { ...snapshot, localDeadlineMs: deadlineAtMs - clockOffsetMs };
}

// A presence push carries a duration measured on the server. Count only the
// local time since receipt so device and server wall clocks can differ.
export const getRemainingSinceReceipt = (duration, receivedAtMs, nowMs) =>
  Math.max(0, duration - Math.max(0, nowMs - receivedAtMs));

export function getTimerRemainingMs(timerSnapshot, nowMs) {
  if (!timerSnapshot) return null;
  if (timerSnapshot.localDeadlineMs != null) {
    return Math.max(0, timerSnapshot.localDeadlineMs - nowMs);
  }
  return getRemainingSinceReceipt(timerSnapshot.remainingMs, timerSnapshot.receivedAtMs, nowMs);
}

export function selectPresentedTimer(snapshot, turnNumber, stageKey) {
  if (!snapshot || (snapshot.turnNumber != null && snapshot.turnNumber !== turnNumber) ||
      snapshot.stageKey !== stageKey) return null;
  return snapshot;
}
