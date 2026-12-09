"use client";

import { useEffect, useMemo, useState } from "react";
import { normalizeLocalTimerSnapshot, normalizeServerTimerSnapshot } from "./timerSnapshot";
import { useServerMatchClock } from "./useServerMatchClock";
import { getActiveDisconnectStateByPlayerId, readPresenceSnapshot } from "./disconnectPresence";
import { getActiveIdleStateByPlayerId, readIdlePresenceSnapshot } from "./idlePresence";

// Pushed snapshots are authoritative. Only a missing timer prop permits the
// HTTP seed; an explicit null intentionally clears the timer.
export function useMatchClockAndPresence({
  matchID,
  isReplay,
  synchronizeTimer = true,
  isConnected,
  timerSnapshot: pushedTimerSnapshot,
  timerServerTimeMs,
  disconnectPresence: pushedDisconnectPresence,
  disconnectServerTimeMs,
  idlePresence: pushedIdlePresence,
  idleServerTimeMs
}) {
  const liveMatchID = synchronizeTimer && !isReplay && isConnected !== false ? matchID : null;
  const clock = useServerMatchClock(liveMatchID);
  const hasPush = pushedTimerSnapshot !== undefined;
  const timer = hasPush ? pushedTimerSnapshot : clock?.timer;
  const serverTimeMs = hasPush ? timerServerTimeMs : clock?.serverTimeMs;
  const clockOffsetMs = clock?.clockOffsetMs ?? null;
  const timerSnapshot = useMemo(() => {
    if (isReplay) return null;
    if (!synchronizeTimer) return normalizeLocalTimerSnapshot(timer);
    return normalizeServerTimerSnapshot(timer, serverTimeMs, clockOffsetMs);
  }, [isReplay, synchronizeTimer, timer, serverTimeMs, clockOffsetMs]);
  const [disconnectPresence, setDisconnectPresence] = useState(null);
  const [idlePresence, setIdlePresence] = useState(null);
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    setDisconnectPresence(null);
    setIdlePresence(null);
  }, [matchID]);

  useEffect(() => {
    if (
      pushedDisconnectPresence === undefined &&
      disconnectServerTimeMs === undefined
    ) {
      return;
    }

    setDisconnectPresence(
      readPresenceSnapshot(
        pushedDisconnectPresence,
        disconnectServerTimeMs
      )
    );
  }, [pushedDisconnectPresence, disconnectServerTimeMs]);

  useEffect(() => {
    if (
      pushedIdlePresence === undefined &&
      idleServerTimeMs === undefined
    ) {
      return;
    }

    setIdlePresence(
      readIdlePresenceSnapshot(
        pushedIdlePresence,
        idleServerTimeMs
      )
    );
  }, [pushedIdlePresence, idleServerTimeMs]);

  const activeIdlePlayerId = idlePresence?.activeIdlePlayerId ?? null;
  const disconnectStateByPlayerId = useMemo(() => {
    return getActiveDisconnectStateByPlayerId(disconnectPresence, nowMs);
  }, [disconnectPresence, nowMs]);
  const idleStateByPlayerId = useMemo(() => {
    return getActiveIdleStateByPlayerId(idlePresence, nowMs);
  }, [idlePresence, nowMs]);
  const hasDisconnectCountdown =
    Object.keys(disconnectStateByPlayerId).length > 0;
  const hasIdleCountdown = Boolean(activeIdlePlayerId);

  useEffect(() => {
    if (!hasDisconnectCountdown && !hasIdleCountdown) return;
    const interval = setInterval(() => setNowMs(Date.now()), 250);
    return () => clearInterval(interval);
  }, [hasDisconnectCountdown, hasIdleCountdown]);

  return {
    timerSnapshot,
    disconnectPresence,
    idlePresence,
    activeIdlePlayerId,
    disconnectStateByPlayerId,
    idleStateByPlayerId
  };
}
