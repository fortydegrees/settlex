import { useSyncExternalStore } from "react";
import { getTimerRemainingMs, readTimerClockMs } from "../../matches/presence/timerSnapshot";

export const LIVE_TURN_TIMER_INTERVAL_MS = 250;
export const LOW_TIMER_THRESHOLD_SECONDS = 5;

const LOW_TIMER_ALERT_SUPPRESSED_STATUS_KINDS = new Set([
  "waiting_for_roll",
  "waiting_for_roll_other",
]);
const LOW_TIMER_ALERT_SUPPRESSED_STATUS_TYPES = new Set(["rolling"]);

export const getTimerSeconds = (ms) => {
  if (ms == null) return Number.POSITIVE_INFINITY;
  return Math.max(0, Math.floor(ms / 1000));
};

export const formatTimer = (ms) => {
  if (ms == null) return null;
  const total = getTimerSeconds(ms);
  const minutes = Math.floor(total / 60);
  const seconds = String(total % 60).padStart(2, "0");
  return minutes + ":" + seconds;
};

export const getLiveTurnTimerPresentation = ({
  timerSnapshot,
  nowMs,
  enabled,
  statusType,
  statusKind,
}) => {
  const timerMs = enabled
    ? getTimerRemainingMs(timerSnapshot, nowMs)
    : null;
  const timerText = formatTimer(timerMs);
  const showStatusTimer = enabled && Boolean(timerText);
  const isLowTimerAlertSuppressed =
    LOW_TIMER_ALERT_SUPPRESSED_STATUS_TYPES.has(statusType) ||
    LOW_TIMER_ALERT_SUPPRESSED_STATUS_KINDS.has(statusKind);

  return {
    timerMs,
    timerText,
    showStatusTimer,
    isLowTimerAlertActive:
      showStatusTimer &&
      !isLowTimerAlertSuppressed &&
      getTimerSeconds(timerMs) <= LOW_TIMER_THRESHOLD_SECONDS,
  };
};

export const startLiveTurnTimerTicker = ({
  enabled,
  onTick,
  nowFn = Date.now,
  setIntervalFn = setInterval,
  clearIntervalFn = clearInterval,
}) => {
  if (!enabled) return () => {};

  const tick = () => onTick(nowFn());
  tick();
  const intervalId = setIntervalFn(tick, LIVE_TURN_TIMER_INTERVAL_MS);
  // A background timer may have been throttled or paused for several seconds.
  const page = globalThis.document;
  const onVisibilityChange = () => {
    if (!page.hidden) tick();
  };
  page?.addEventListener("visibilitychange", onVisibilityChange);
  return () => {
    clearIntervalFn(intervalId);
    page?.removeEventListener("visibilitychange", onVisibilityChange);
  };
};

// The portrait, action box and low-time cue receive the same immutable
// snapshot. Sample it once per tick, even when a reader mounts mid-second.
const turnClocks = new WeakMap();
const stoppedClock = { subscribe: () => () => {}, getSnapshot: () => null, getSeconds: () => null };

export function getTurnClock(timerSnapshot) {
  if (!timerSnapshot) return stoppedClock;
  const existing = turnClocks.get(timerSnapshot);
  if (existing) return existing;

  const nowFn = timerSnapshot.localDeadlineMs != null ? readTimerClockMs : Date.now;
  const listeners = new Set();
  let nowMs = null;
  let stop;
  const clock = {
    getSnapshot: () => (nowMs ??= nowFn()),
    getSeconds: () => getTimerSeconds(getTimerRemainingMs(timerSnapshot, clock.getSnapshot())),
    subscribe(listener) {
      listeners.add(listener);
      if (listeners.size === 1) {
        let lastSecond;
        stop = startLiveTurnTimerTicker({
          enabled: true,
          nowFn,
          onTick(time) {
            // Keep the exact sample for readers, but only wake the HUD and
            // sound cue when the displayed second changes.
            nowMs = time;
            const second = clock.getSeconds();
            if (second === lastSecond) return;
            lastSecond = second;
            for (const notify of listeners) notify();
          },
        });
      }
      return () => {
        listeners.delete(listener);
        if (!listeners.size) {
          stop();
          nowMs = null;
        }
      };
    },
  };
  turnClocks.set(timerSnapshot, clock);
  return clock;
}

export function useLiveTurnTimer({
  timerSnapshot,
  enabled,
  statusType,
  statusKind,
}) {
  const clock = getTurnClock(enabled ? timerSnapshot : null);
  const seconds = useSyncExternalStore(clock.subscribe, clock.getSeconds, clock.getSeconds);

  return getLiveTurnTimerPresentation({
    timerSnapshot,
    nowMs: clock.getSnapshot(),
    enabled: seconds != null,
    statusType,
    statusKind,
  });
}
