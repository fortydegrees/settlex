"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { writeBrowserStorage } from "../../../../lib/client/browserStorage.js";
import { getCredentialsStorageKey, writeLastActiveMatch } from "../session/activeMatchStorage";
import { resolveLobbyView } from "./lobbyPresentation";

// Lobby changes arrive over a server-sent event stream. The poll only runs while
// that stream is down (or unsupported), so the room still keeps up.
const LOBBY_FALLBACK_POLL_MS = 1500;

export const requestLobbyJson = async (route, { method = "GET", body } = {}) => {
  const response = await fetch(route, {
    method,
    cache: "no-store",
    ...(method === "GET" ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) }),
  });
  const details = await response.json().catch(() => null);
  if (!response.ok) {
    throw Object.assign(new Error(details?.error || `HTTP ${response.status}`), {
      status: response.status,
      code: details?.code,
    });
  }
  return details;
};

// Keeps the seat on this device too, so the game page and the "back to your
// game" banner find it even if the cookie is cleared.
export const rememberGameSeat = (game, playerName) => {
  try {
    writeBrowserStorage(
      window.localStorage,
      getCredentialsStorageKey({ matchID: game.matchID, playerID: game.playerID }),
      game.credentials
    );
    writeLastActiveMatch(window.localStorage, {
      matchID: game.matchID,
      playerID: String(game.playerID),
      playerName,
    });
  } catch {
    // The credential cookie set by the server also restores the seat.
  }
};

// Owns one lobby room: follows it live, runs the room's actions, and moves
// seated players into the game (and visitors to watching it) once it starts.
export function useLobbyRoom({ lobbyId, initialLobby = null, ensureIdentity, navigate }) {
  const [lobby, setLobby] = useState(initialLobby);
  const [loadError, setLoadError] = useState(null);
  const [pending, setPending] = useState({});
  const [error, setError] = useState("");
  const [live, setLive] = useState(false);
  // Bumped when the viewer's identity changes (joining as a new guest), so the
  // stream reconnects and is read as the new viewer.
  const [streamEpoch, setStreamEpoch] = useState(0);
  const enteringRef = useRef(false);
  const base = `/api/lobbies/${encodeURIComponent(lobbyId)}`;
  const view = lobby ? resolveLobbyView(lobby) : null;

  const refresh = useCallback(async () => {
    try {
      const next = await requestLobbyJson(base);
      setLobby(next);
      setLoadError(null);
      return next;
    } catch (err) {
      setLoadError(err);
      return null;
    }
  }, [base]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const watching = view === "host" || view === "guest" || view === "visitor";

  useEffect(() => {
    if (!watching || typeof EventSource === "undefined") return undefined;
    const source = new EventSource(`${base}/events`);
    source.addEventListener("lobby", (event) => {
      try {
        setLobby(JSON.parse(event.data));
        setLoadError(null);
      } catch {
        // A malformed frame is skipped; the next one replaces it.
      }
    });
    source.onopen = () => setLive(true);
    source.onerror = () => setLive(false);
    return () => {
      source.close();
      setLive(false);
    };
  }, [base, watching, streamEpoch]);

  useEffect(() => {
    if (!watching || live) return undefined;
    let active = true;
    let timeout;
    const poll = async () => {
      await refresh();
      if (active) timeout = setTimeout(poll, LOBBY_FALLBACK_POLL_MS);
    };
    timeout = setTimeout(poll, LOBBY_FALLBACK_POLL_MS);
    return () => {
      active = false;
      clearTimeout(timeout);
    };
  }, [watching, live, refresh]);

  // Started: players collect their seat, everyone else watches.
  useEffect(() => {
    if (!lobby?.gameMatchID) return;
    if (view === "spectating") {
      navigate(`/g/${lobby.gameMatchID}`);
      return;
    }
    if (view !== "playing" || enteringRef.current) return;
    enteringRef.current = true;
    requestLobbyJson(`${base}/enter`, { method: "POST" })
      .then(({ game }) => {
        rememberGameSeat(game, lobby.seats.find((seat) => seat.isYou)?.name);
        navigate(`/g/${game.matchID}`);
      })
      .catch((err) => {
        enteringRef.current = false;
        setError(err?.message || "Couldn't open the game.");
      });
  }, [base, lobby, navigate, view]);

  const run = useCallback(async (key, task) => {
    setPending((current) => ({ ...current, [key]: true }));
    setError("");
    try {
      return await task();
    } catch (err) {
      setError(err?.message || "Something went wrong.");
      await refresh();
      return null;
    } finally {
      setPending((current) => ({ ...current, [key]: false }));
    }
  }, [refresh]);

  const act = useCallback((key, action, body) => run(key, async () => {
    const next = await requestLobbyJson(`${base}/${action}`, { method: "POST", body });
    // start returns { lobby, game }; every other action returns the lobby.
    setLobby(next?.lobby ?? next);
    return next;
  }), [base, run]);

  const join = useCallback((event) => {
    event?.preventDefault?.();
    return run("join", async () => {
      await ensureIdentity();
      setLobby(await requestLobbyJson(`${base}/join`, { method: "POST" }));
      setStreamEpoch((epoch) => epoch + 1);
    });
  }, [base, ensureIdentity, run]);

  const start = useCallback(() => act("start", "start"), [act]);
  const configure = useCallback((patch) => act("settings", "settings", patch), [act]);
  const updateSeat = useCallback((patch) => act("seat", "seat", patch), [act]);
  const close = useCallback(() => act("close", "close"), [act]);
  const leave = useCallback((destination = "/") => run("leave", async () => {
    try {
      await requestLobbyJson(`${base}/leave`, { method: "POST" });
    } catch (err) {
      // A lobby that is gone or closed has already let the seat go.
      if (err?.status !== 404 && err?.status !== 410) throw err;
    }
    navigate(typeof destination === "string" ? destination : "/");
  }), [base, navigate, run]);

  return {
    lobby,
    view,
    loadError,
    retryLoad: () => run("load", refresh),
    pending,
    error,
    setError,
    join,
    start,
    configure,
    updateSeat,
    close,
    leave,
  };
}
