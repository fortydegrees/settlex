import { useEffect, useState } from "react";
import { getLobbyServerOrigin } from "../session/serverOrigins";
import { getTimerClockOffset, readTimerClockMs } from "./timerSnapshot";

const CLOCK_SYNC_RETRY_MS = 3_000;
const CLOCK_SYNC_INTERVAL_MS = 30_000;

export function useServerMatchClock(matchID) {
  const [sample, setSample] = useState(null);

  useEffect(() => {
    if (!matchID) return;

    let active = true;
    let controller;
    let retryId;
    let requestTimeoutId;

    async function sync() {
      clearTimeout(retryId);
      if (controller || document.hidden) return;

      controller = new AbortController();
      requestTimeoutId = setTimeout(() => controller.abort(), CLOCK_SYNC_RETRY_MS);
      const sentAtMs = readTimerClockMs();
      let clockOffsetMs = null;
      try {
        const response = await fetch(`${getLobbyServerOrigin()}/timer/${encodeURIComponent(matchID)}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const receivedAtMs = readTimerClockMs();
        if (!response.ok) return;
        const data = await response.json();
        if (!active || controller.signal.aborted) return;

        clockOffsetMs = getTimerClockOffset({ serverTimeMs: data.serverTimeMs, sentAtMs, receivedAtMs });
        if (clockOffsetMs !== null) {
          setSample({ matchID, clockOffsetMs, timer: data.timer, serverTimeMs: data.serverTimeMs });
        }
      } catch {
        // Keep the last usable sample while a fresh one is unavailable.
      } finally {
        clearTimeout(requestTimeoutId);
        controller = null;
        if (active) {
          retryId = setTimeout(sync, clockOffsetMs === null ? CLOCK_SYNC_RETRY_MS : CLOCK_SYNC_INTERVAL_MS);
        }
      }
    }

    void sync();
    document.addEventListener("visibilitychange", sync);
    return () => {
      active = false;
      clearTimeout(retryId);
      clearTimeout(requestTimeoutId);
      controller?.abort();
      document.removeEventListener("visibilitychange", sync);
    };
  }, [matchID]);

  return sample?.matchID === matchID ? sample : null;
}
