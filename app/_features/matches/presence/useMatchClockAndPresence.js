"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { normalizeLocalTimerSnapshot, normalizeServerTimerSnapshot } from "./timerSnapshot";
import { useServerMatchClock } from "./useServerMatchClock";
import { getActiveDisconnectStateByPlayerId, readPresenceSnapshot } from "./disconnectPresence";
import { getActiveIdleStateByPlayerId, readIdlePresenceSnapshot } from "./idlePresence";

// A warning still appears for the last fraction of a second at 0:00.
// Removing it at the deadline is a separate change from showing zero.
function countdownsChanged(previous, next) {
  const players = Object.keys(previous);
  return players.length !== Object.keys(next).length || players.some(id =>
    !next[id] || Math.floor(previous[id].remainingMs / 1000) !== Math.floor(next[id].remainingMs / 1000)
  );
}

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
  const [nowMs, setNowMs] = useState(Date.now);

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
  const hasCountdown = Object.keys(disconnectStateByPlayerId).length > 0 ||
    Object.keys(idleStateByPlayerId).length > 0;

  // New presence pushes must not restart the 250 ms interval and postpone
  // a different player's countdown. Read the latest committed state each tick.
  const checkCountdowns = useRef(null);
  useEffect(() => {
    checkCountdowns.current = () => {
      const now = Date.now();
      if (
        countdownsChanged(disconnectStateByPlayerId, getActiveDisconnectStateByPlayerId(disconnectPresence, now)) ||
        countdownsChanged(idleStateByPlayerId, getActiveIdleStateByPlayerId(idlePresence, now))
      ) {
        setNowMs(now);
      }
    };
  }, [disconnectPresence, idlePresence, disconnectStateByPlayerId, idleStateByPlayerId]);

  useEffect(() => {
    if (!hasCountdown) return;
    const interval = setInterval(() => checkCountdowns.current(), 250);
    return () => clearInterval(interval);
  }, [hasCountdown]);

  return {
    timerSnapshot,
    disconnectPresence,
    idlePresence,
    activeIdlePlayerId,
    disconnectStateByPlayerId,
    idleStateByPlayerId
  };
}
