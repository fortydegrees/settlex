"use client";

import { useEffect, useState } from "react";

const pending = { status: "pending" };
const unrated = { status: "unrated" };

export function startPostgameRatingRequest({ matchID, onResult, fetchImpl = fetch }) {
  const controller = new AbortController();
  const { signal } = controller;
  let retryTimer;
  let delay = 750;

  const poll = async () => {
    try {
      const response = await fetchImpl(
        `/api/matches/${encodeURIComponent(matchID)}/rating`, { signal }
      );
      const result = response.status === 404
        ? unrated
        : response.ok && response.status !== 202 ? await response.json() : null;
      if (signal.aborted) return;
      if (result) {
        onResult(result);
        return;
      }
    } catch {
      // Server or connection can recover while the archived write retries.
    }

    if (signal.aborted) return;
    retryTimer = setTimeout(poll, delay);
    delay = Math.min(delay * 2, 10_000);
  };

  void poll();
  return () => {
    controller.abort();
    clearTimeout(retryTimer);
  };
}

export function usePostgameRatingResult({ matchID, enabled }) {
  const [request, setRequest] = useState(null);
  const result = request && request.matchID === matchID ? request.result : null;

  useEffect(() => {
    if (!enabled || result) return undefined;
    return startPostgameRatingRequest({
      matchID,
      onResult: (rating) => setRequest({ matchID, result: rating }),
    });
  }, [enabled, matchID, result]);

  return enabled ? result ?? pending : null;
}
