"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  LOBBY_HEARTBEAT_INTERVAL_MS,
  isLobbyMatch,
  resolveLobbyState,
} from "../../../../lib/shared/matchLobby.js";
import { resolveLobbyView } from "./lobbyPresentation";

const LOBBY_POLL_MS = 1500;
const ROOM_VIEWS = new Set(["host", "guest", "visitor", "closed"]);

const postJson = async (route, body) => {
  const response = await fetch(route, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body ?? {}),
  });
  let details = null;
  try {
    details = await response.json();
  } catch {
    details = null;
  }
  if (!response.ok) {
    throw Object.assign(new Error(details?.error || `HTTP ${response.status}`), {
      status: response.status,
      code: details?.code,
    });
  }
  return details;
};

// Owns a lobby's room behaviour for the match page. The page keeps seat
// ownership (playerID + credentials) and hands seat changes back through
// onSeated / onLeft, so a started lobby falls straight through to the game.
export function useLobbyRoom({
  matchID,
  match,
  playerID,
  credentials,
  refreshMatch,
  ensureIdentity,
  onSeated,
  onLeft,
}) {
  const isLobby = Boolean(match && isLobbyMatch(match));
  const lobbyState = useMemo(
    () => (isLobby ? resolveLobbyState({ ...match, matchID }, { now: new Date() }) : null),
    [isLobby, match, matchID]
  );
  const seatedPlayerID = credentials && playerID !== "" && playerID != null ? String(playerID) : null;
  const view = isLobby ? resolveLobbyView({ lobbyState, seatedPlayerID }) : null;
  const showRoom = ROOM_VIEWS.has(view);
  const [pending, setPending] = useState({ join: false, start: false, leave: false });
  const [error, setError] = useState("");
  const seatRef = useRef(null);
  seatRef.current = seatedPlayerID ? { playerID: seatedPlayerID, credentials } : null;

  // Everyone in the room watches seats fill and the host's Start.
  const polling = view === "host" || view === "guest" || view === "visitor";
  useEffect(() => {
    if (!polling) return undefined;
    let active = true;
    let timeout;
    const poll = async () => {
      await refreshMatch();
      if (active) timeout = setTimeout(poll, LOBBY_POLL_MS);
    };
    timeout = setTimeout(poll, LOBBY_POLL_MS);
    return () => {
      active = false;
      clearTimeout(timeout);
    };
  }, [polling, refreshMatch]);

  // The host's page keeps the lobby open and listed while it is on screen.
  useEffect(() => {
    if (view !== "host") return undefined;
    const beat = () => {
      const seat = seatRef.current;
      if (!seat) return;
      void postJson(`/api/lobbies/${matchID}/presence`, seat).catch(() => {});
    };
    beat();
    const interval = setInterval(beat, LOBBY_HEARTBEAT_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [matchID, view]);

  const run = useCallback(async (key, task) => {
    setPending((current) => ({ ...current, [key]: true }));
    setError("");
    try {
      return await task();
    } catch (err) {
      setError(err?.message || "Something went wrong.");
      await refreshMatch();
      return null;
    } finally {
      setPending((current) => ({ ...current, [key]: false }));
    }
  }, [refreshMatch]);

  const join = useCallback((event) => {
    event?.preventDefault?.();
    return run("join", async () => {
      const identity = await ensureIdentity();
      const joined = await postJson(`/api/lobbies/${matchID}/join`);
      if (!joined?.playerCredentials) throw new Error("Join succeeded but returned no credentials.");
      onSeated({
        playerID: String(joined.playerID),
        credentials: joined.playerCredentials,
        playerName: identity?.account?.currentUsername,
      });
      await refreshMatch();
    });
  }, [ensureIdentity, matchID, onSeated, refreshMatch, run]);

  const start = useCallback(() => run("start", async () => {
    await postJson(`/api/lobbies/${matchID}/start`, seatRef.current);
    await refreshMatch();
  }), [matchID, refreshMatch, run]);

  // `destination` lets the closed room's "Find a lobby" release a stale seat
  // on its way out, the same as Leave does.
  const leave = useCallback((destination = "/") => run("leave", async () => {
    const seat = seatRef.current;
    if (seat) {
      try {
        await postJson(`/api/lobbies/${matchID}/leave`, seat);
      } catch (err) {
        // A closed lobby may already be gone; the seat is released either way.
        if (err?.status !== 410 && err?.status !== 404) throw err;
      }
    }
    onLeft(seat, typeof destination === "string" ? destination : "/");
  }), [matchID, onLeft, run]);

  return { isLobby, lobbyState, view, showRoom, seatedPlayerID, pending, error, setError, join, start, leave };
}
