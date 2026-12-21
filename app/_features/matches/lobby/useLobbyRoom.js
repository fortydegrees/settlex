"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { writeBrowserStorage } from "../../../../lib/client/browserStorage.js";
import { getCredentialsStorageKey, writeLastActiveMatch } from "../session/activeMatchStorage";
import { applyLobbyPreview, resolveLobbyView } from "./lobbyPresentation";
import { createLobbyChatSender } from "./lobbyChatOutbox";
import { describeLobbyFailure, requestLobbyAdmission, requestLobbyJson } from "./lobbyRequests";
import { useLobbyPagePresence } from "./useLobbyPagePresence";
import { departLobby, getLobbyDeparture } from "./lobbyDeparture";
import { createLobbySeatChanges, previewLobbySeat } from "./lobbySeatChanges";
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

export function useLobbyRoom({ lobbyId, initialLobby = null, claimOnOpen = false, ensureIdentity, navigate, accountId, onGameStart }) {
  const [confirmedLobby, setLobby] = useState(initialLobby);
  const [loadError, setLoadError] = useState(null);
  const [pending, setPending] = useState({});
  const [error, setError] = useState("");
  const [admissionError, setAdmissionError] = useState("");
  // A lost Join response is reconciled by the room read or stream in finish().
  if (admissionError && confirmedLobby?.viewer?.seated) setAdmissionError("");
  const [live, setLive] = useState(false);
  const [streamEpoch, setStreamEpoch] = useState(0);
  const [patches, setPatches] = useState([]);
  const [seatIntents, setSeatIntents] = useState([]);
  const seatChanges = useRef(null);
  const queue = useRef([]);
  const queuedRemoval = useRef(null);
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
  const lobby = previewLobbySeat(patches.reduce(applyLobbyPreview, confirmedLobby), seatIntents);
  const view = lobby ? resolveLobbyView(lobby) : null;
  const watching = view === "host" || view === "guest" || view === "visitor";

  useLobbyPagePresence(confirmedLobby);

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
    if (!claimOnOpen) void refresh();
    return () => { version.current += 1; };
  }, [claimOnOpen, refresh]);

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
        if (!mounted.current || leaving.current) return;
        rememberGameSeat(game, lobby.seats.find((seat) => seat.isYou)?.name);
        if (game.matchID === lobby.gameMatchID) {
          try {
            onGameStart?.(lobby);
          } catch {
            // The transition must never block a confirmed seat.
          }
        }
        navigate(`/g/${game.matchID}`);
      })
      .catch((err) => {
        entering.current = false;
        setError(describeLobbyFailure(err, "Couldn’t open the game. Reload the page to try again."));
      });
  }, [base, lobby, navigate, onGameStart, view]);

  const begin = useCallback((key, preserveError = false) => {
    version.current += 1;
    mutation.current = key;
    setPending({ [key]: true });
    setAdmissionError("");
    if (!preserveError) setError("");
  }, []);

  const finish = useCallback((reread = true) => {
    mutation.current = null;
    if (leaving.current || !mounted.current) return;
    // Reopen the stream from server truth. Frames queued on the old stream
    // during the mutation must not overwrite its response.
    streamVersion.current += 1;
    setStreamEpoch((epoch) => epoch + 1);
    setPending({});
    if (reread) void refresh();
  }, [refresh]);

  const act = useCallback(async (key, body, preserveError = false) => {
    if (mutation.current || leaving.current) return;
    begin(key, preserveError);
    const admission = ["arrive", "join", "rejoin"].includes(key);
    let expectedAccount = accountId;
    let admissionConfirmed = false;
    try {
      if (admission) {
        const departure = getLobbyDeparture();
        if (departure?.status === "pending" && departure.lobbyId === lobbyId) await departure.settled;
        if (!mounted.current || leaving.current) return;
        if (!expectedAccount && key !== "rejoin") expectedAccount = (await ensureIdentity())?.account?.id;
        if (!mounted.current || leaving.current) return;
      }
      const next = admission
        ? await requestLobbyAdmission(base, key, expectedAccount)
        : await requestLobbyJson(`${base}/${key}`, { method: "POST", body });
      admissionConfirmed = admission;
      if (mounted.current && !leaving.current) setLobby(next.lobby ?? next);
      else if (["arrive", "join", "rejoin"].includes(key) && next.viewer?.seated) {
        const seat = next.seats.find((seat) => seat.isYou);
        if (seat) await requestLobbyJson(`${base}/presence`, { method: "POST", keepalive: true,
          body: { seatKey: seat.seatKey, pageId: crypto.randomUUID(), open: false } });
      }
    } catch (err) {
      const waiting = key === "start" && ["NOT_READY", "LOBBY_NOT_FULL"].includes(err.code);
      if (waiting) return "waiting";
      if (mounted.current && !leaving.current) {
        const report = admission ? setAdmissionError : setError;
        report(describeLobbyFailure(err, admission ? "Couldn’t join the lobby. Try again." : "Couldn’t confirm the change. Check the lobby and try again."));
      }
    } finally {
      finish(!admissionConfirmed);
    }
  }, [accountId, base, begin, ensureIdentity, finish, lobbyId]);

  // Try once per visit. A spectator can choose an open seat later.
  useEffect(() => {
    if (arrived.current) return;
    if (!confirmedLobby && claimOnOpen) {
      arrived.current = true;
      void act("arrive");
      return;
    }
    if (confirmedLobby?.status !== "open" || confirmedLobby.starting) return;
    arrived.current = true;
    if (!confirmedLobby.viewer?.seated && !confirmedLobby.viewer?.reconnectSeatKey) void act("arrive");
  }, [act, claimOnOpen, confirmedLobby]);

  const updateSeat = async (patch) => {
    if (!mounted.current || leaving.current || (mutation.current && mutation.current !== "seat")) return;
    const changes = seatChanges.current ?? createLobbySeatChanges({
      lobby: confirmedLobby,
      active: () => mounted.current && !leaving.current,
      write: (body) => requestLobbyJson(`${base}/seat`, { method: "POST", body }),
      read: () => requestLobbyJson(base, { accountId }),
      onConfirm: setLobby, onPreview: setSeatIntents, onError: setError,
    });
    if (!changes.select(patch, lobby) || seatChanges.current) return;
    seatChanges.current = changes;
    begin("seat");
    try {
      await changes.flush();
    } finally {
      seatChanges.current = null;
      finish();
    }
  };

  const configure = async (patch) => {
    if (leaving.current || queuedRemoval.current || (mutation.current && mutation.current !== "settings")) return;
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
          setError(describeLobbyFailure(err, "Couldn’t confirm the rule change. Check the settings and try again."));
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
    const seatKey = queuedRemoval.current;
    queuedRemoval.current = null;
    if (seatKey && mounted.current && !leaving.current) {
      mutation.current = null;
      await act("remove", { seatKey }, true);
    } else {
      finish();
    }
  };

  const remove = (seatKey) => {
    if (mutation.current !== "settings") return act("remove", { seatKey });
    if (!queuedRemoval.current) {
      queuedRemoval.current = seatKey;
      setPending({ settings: true, remove: true });
    }
  };

  const leave = () => {
    if (leaving.current || (mutation.current && !["settings", "seat"].includes(mutation.current))) return;
    leaving.current = true;
    version.current += 1;
    queue.current = [];
    clearCreatedLobby(lobbyId);
    setPending({ leave: true });
    departLobby({ lobbyId, action: "leave", accountId, seatKey: lobby?.seats?.find((seat) => seat.isYou)?.seatKey });
    // A pending switch to private must also hide this room on return.
    const departingRoom = lobby.visibility === "private" ? { ...confirmedLobby, visibility: "private" } : confirmedLobby;
    navigate("/lobbies", departingRoom);
  };

  const start = async () => {
    if (lobby.canStart) return act("start");
    if (checkingReady.current || mutation.current || leaving.current) return;
    // Ask for the waiting message without locking unrelated host controls.
    // A guest who readies during this request still needs a fresh Start click.
    checkingReady.current = true;
    setError("");
    try {
      await requestLobbyJson(`${base}/readiness`, { method: "POST" });
    } catch (err) {
      if (["NOT_READY", "LOBBY_NOT_FULL"].includes(err.code)) return "waiting";
      if (mounted.current && !leaving.current) setError(describeLobbyFailure(err, "Couldn’t check if everyone is ready. Try again."));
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

  const sendMessage = useMemo(() => createLobbyChatSender({
    accountId, ensureIdentity,
    post: (body) => requestLobbyJson(`${base}/chat`, { method: "POST", body }),
  }), [accountId, base, ensureIdentity]);

  return {
    lobby,
    confirmedLobby,
    joining: Boolean(pending.join || pending.arrive || (!arrived.current && view === "visitor" && !confirmedLobby?.viewer?.reconnectSeatKey)),
    view,
    loadError,
    retryLoad,
    pending,
    error: error || admissionError,
    dismissError: () => error ? setError("") : setAdmissionError(""),
    join: () => act("join"),
    rejoin: () => act("rejoin"),
    start,
    sendMessage,
    updateSeat,
    configure,
    remove,
    leave,
  };
}
