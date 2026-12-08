"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { writeBrowserStorage } from "../../../../lib/client/browserStorage.js";
import { getCredentialsStorageKey, writeLastActiveMatch } from "../session/activeMatchStorage";
import { applyLobbyPreview, resolveLobbyView } from "./lobbyPresentation";
import { requestLobbyJson } from "./lobbyRequests";
import { departLobby } from "./lobbyDeparture";
import { clearCreatedLobby } from "./useLobbyCreation";

const LOBBY_FALLBACK_POLL_MS = 1500;

// The credential cookie set by the server can restore the seat too.
const rememberGameSeat = (game, playerName) => {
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
    // Browser storage may be unavailable.
  }
};

export function useLobbyRoom({ lobbyId, initialLobby = null, ensureIdentity, navigate, accountId }) {
  const [confirmedLobby, setLobby] = useState(initialLobby);
  const [loadError, setLoadError] = useState(null);
  const [pending, setPending] = useState({});
  const [error, setError] = useState("");
  const [live, setLive] = useState(false);
  const [streamEpoch, setStreamEpoch] = useState(0);
  const [patches, setPatches] = useState([]);
  const [readyPreview, setReadyPreview] = useState(null);
  const nextReady = useRef(null);
  const queue = useRef([]);
  const version = useRef(0);
  const streamVersion = useRef(0);
  const mutation = useRef(null);
  const leaving = useRef(false);
  const entering = useRef(false);
  const arrived = useRef(false);
  const mounted = useRef(false);
  const checkingReady = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const base = `/api/lobbies/${encodeURIComponent(lobbyId)}`;
  let lobby = patches.reduce(applyLobbyPreview, confirmedLobby);
  if (readyPreview && lobby?.settingsKey === readyPreview.settingsKey && !lobby.starting) {
    lobby = { ...lobby, seats: lobby.seats.map((seat) => seat.isYou && !seat.isHost && seat.seatKey === readyPreview.seatKey
      ? { ...seat, ready: readyPreview.ready } : seat) };
  }
  const view = lobby ? resolveLobbyView(lobby) : null;
  const watching = view === "host" || view === "guest" || view === "visitor";

  const guestSeatKey = view === "guest" ? lobby.seats.find((seat) => seat.isYou)?.seatKey : lobby?.viewer?.reconnectSeatKey;

  useEffect(() => {
    if (!guestSeatKey) return;
    let pageId;
    const report = (open) => {
      if (!pageId) return;
      void requestLobbyJson(`${base}/presence`, {
        method: "POST", keepalive: !open, body: { seatKey: guestSeatKey, pageId, open },
      }).catch(() => {}); // A lost departure still falls back to the seat timeout.
    };
    const arrive = () => {
      if (pageId) return;
      pageId = crypto.randomUUID();
      report(true);
    };
    const depart = () => {
      report(false);
      pageId = null;
    };
    arrive();
    const heartbeat = window.setInterval(() => report(true), 60_000);
    window.addEventListener("pagehide", depart);
    window.addEventListener("pageshow", arrive);
    return () => {
      window.clearInterval(heartbeat);
      window.removeEventListener("pagehide", depart);
      window.removeEventListener("pageshow", arrive);
      depart();
    };
  }, [base, guestSeatKey]);

  const refresh = useCallback(async () => {
    if (leaving.current || mutation.current) return;
    const generation = ++version.current;
    try {
      const next = await requestLobbyJson(base);
      if (generation !== version.current) return;
      setLobby(next);
      setLoadError(null);
      clearCreatedLobby(lobbyId);
    } catch (err) {
      if (generation === version.current) setLoadError(err);
    }
  }, [base, lobbyId]);

  useEffect(() => {
    void refresh();
    return () => { version.current += 1; };
  }, [refresh]);

  useEffect(() => {
    if (!watching || typeof EventSource === "undefined") return undefined;
    let active = true;
    const generation = streamVersion.current;
    const source = new EventSource(`${base}/events`);
    source.addEventListener("lobby", (event) => {
      if (!active || generation !== streamVersion.current || leaving.current || mutation.current) return;
      try {
        const next = JSON.parse(event.data);
        version.current += 1;
        setLobby(next);
        setLoadError(null);
      } catch {
        // A malformed frame is skipped.
      }
    });
    source.onopen = () => setLive(true);
    source.onerror = () => setLive(false);
    return () => {
      active = false;
      source.close();
      setLive(false);
    };
  }, [accountId, base, watching, streamEpoch]);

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

  useEffect(() => {
    if (!lobby?.gameMatchID || leaving.current) return;
    if (view === "spectating") {
      navigate(`/g/${lobby.gameMatchID}`);
      return;
    }
    if (view !== "playing" || entering.current) return;
    entering.current = true;
    requestLobbyJson(`${base}/enter`, { method: "POST" })
      .then(({ game }) => {
        rememberGameSeat(game, lobby.seats.find((seat) => seat.isYou)?.name);
        navigate(`/g/${game.matchID}`);
      })
      .catch((err) => {
        entering.current = false;
        setError(err?.message || "Couldn't open the game.");
      });
  }, [base, lobby, navigate, view]);

  const begin = useCallback((key) => {
    version.current += 1;
    mutation.current = key;
    setPending({ [key]: true });
    setError("");
  }, []);

  const finish = useCallback(() => {
    mutation.current = null;
    if (leaving.current || !mounted.current) return;
    // Reopen the stream from server truth. Frames queued on the old stream
    // during the mutation must not overwrite its response.
    streamVersion.current += 1;
    setStreamEpoch((epoch) => epoch + 1);
    setPending({});
    void refresh();
  }, [refresh]);

  const act = useCallback(async (key, body) => {
    if (mutation.current || leaving.current) return;
    begin(key);
    try {
      if (key === "join" || key === "arrive") {
        await ensureIdentity();
        if (!mounted.current || leaving.current) return;
      }
      const next = await requestLobbyJson(`${base}/${key}`, { method: "POST", body });
      if (mounted.current && !leaving.current) setLobby(next.lobby ?? next);
      else if (["arrive", "join", "rejoin"].includes(key) && next.viewer?.seated) {
        const seat = next.seats.find((seat) => seat.isYou && !seat.isHost);
        if (seat) await requestLobbyJson(`${base}/presence`, { method: "POST", keepalive: true,
          body: { seatKey: seat.seatKey, pageId: crypto.randomUUID(), open: false } });
      }
    } catch (err) {
      const waiting = key === "start" && ["NOT_READY", "LOBBY_NOT_FULL"].includes(err.code);
      if (waiting) return "waiting";
      if (mounted.current && !leaving.current) setError(err?.message || "Something went wrong.");
    } finally {
      finish();
    }
  }, [base, begin, ensureIdentity, finish]);

  // Try once per visit. A spectator can choose an open seat later.
  useEffect(() => {
    if (arrived.current || confirmedLobby?.status !== "open" || confirmedLobby.starting) return;
    arrived.current = true;
    if (!confirmedLobby.viewer?.seated && !confirmedLobby.viewer?.reconnectSeatKey) void act("arrive");
  }, [act, confirmedLobby]);

  // Keep the latest click visible while writes run in order. A reversal can
  // arrive while its predecessor is in flight.
  const setReady = async (patch) => {
    if (!guestSeatKey || leaving.current || (mutation.current && mutation.current !== "ready")) return;
    const intent = { ...patch, seatKey: guestSeatKey };
    nextReady.current = intent;
    setReadyPreview(intent);
    if (mutation.current) return;
    begin("ready");
    try {
      while (nextReady.current && !leaving.current) {
        const body = nextReady.current;
        nextReady.current = null;
        const next = await requestLobbyJson(`${base}/seat`, { method: "POST", body });
        if (!leaving.current) setLobby(next);
        if (nextReady.current?.ready === body.ready) nextReady.current = null;
      }
    } catch (err) {
      if (!leaving.current) setError(err?.message || "Couldn't update Ready.");
    } finally {
      nextReady.current = null;
      setReadyPreview(null);
      finish();
    }
  };

  const configure = async (patch) => {
    if (leaving.current || (mutation.current && mutation.current !== "settings")) return;
    queue.current.push(patch);
    setPatches([...queue.current]);
    if (mutation.current) return;
    begin("settings");

    let confirmed = confirmedLobby;
    while (queue.current.length && !leaving.current) {
      try {
        confirmed = await requestLobbyJson(`${base}/settings`, {
          method: "POST",
          body: {
            ...queue.current[0],
            expected: {
              settingsKey: confirmed.settingsKey, visibility: confirmed.visibility,
              basePreset: confirmed.basePreset,
            },
          },
        });
        if (!leaving.current) setLobby(confirmed);
      } catch (err) {
        if (!leaving.current) {
          setError(err?.message || "Couldn't save the lobby setting.");
          // Rebase any remaining edits before another write after a lost response.
          try {
            confirmed = await requestLobbyJson(base);
            if (!leaving.current) setLobby(confirmed);
          } catch {
            queue.current = [];
          }
        }
      }
      queue.current.shift();
      if (!leaving.current) setPatches([...queue.current]);
    }
    finish();
  };

  const exit = (action, destination = "/") => {
    if (leaving.current || (mutation.current && !["settings", "ready"].includes(mutation.current))) return;
    leaving.current = true;
    version.current += 1;
    queue.current = [];
    setPending({ [action]: true });
    departLobby({ lobbyId, action, accountId });
    navigate(destination);
  };

  const start = async () => {
    if (lobby.canStart) return act("start");
    if (checkingReady.current || mutation.current || leaving.current) return;
    // Ask for the waiting message without locking unrelated host controls.
    // A guest who readies during this request still needs a fresh Start click.
    checkingReady.current = true;
    try {
      await requestLobbyJson(`${base}/readiness`, { method: "POST" });
    } catch (err) {
      if (["NOT_READY", "LOBBY_NOT_FULL"].includes(err.code)) return "waiting";
      if (mounted.current && !leaving.current) setError(err?.message || "Couldn't check readiness.");
    } finally {
      checkingReady.current = false;
      if (mounted.current) void refresh();
    }
  };

  const retryLoad = async () => {
    setPending({ load: true });
    await refresh();
    setPending({});
  };

  return {
    lobby,
    confirmedLobby,
    view,
    loadError,
    retryLoad,
    pending,
    error,
    join: () => act("join"),
    rejoin: () => act("rejoin"),
    start,
    sendMessage: async (body) => {
      if (!accountId) await ensureIdentity();
      return requestLobbyJson(`${base}/chat`, { method: "POST", body });
    },
    updateSeat: (patch) => patch.ready == null ? act("seat", patch) : setReady(patch),
    configure,
    remove: (seatKey) => act("remove", { seatKey }),
    leave: (destination) => exit("leave", destination),
  };
}
