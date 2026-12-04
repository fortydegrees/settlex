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
  const queue = useRef([]);
  const version = useRef(0);
  const streamVersion = useRef(0);
  const mutation = useRef(null);
  const leaving = useRef(false);
  const entering = useRef(false);

  const base = `/api/lobbies/${encodeURIComponent(lobbyId)}`;
  const lobby = patches.reduce(applyLobbyPreview, confirmedLobby);
  const view = lobby ? resolveLobbyView(lobby) : null;
  const watching = view === "host" || view === "guest" || view === "visitor";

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

  const begin = (key) => {
    version.current += 1;
    mutation.current = key;
    setPending({ [key]: true });
    setError("");
  };

  const finish = () => {
    mutation.current = null;
    if (leaving.current) return;
    // Reopen the stream from server truth. Frames queued on the old stream
    // during the mutation must not overwrite its response.
    streamVersion.current += 1;
    setStreamEpoch((epoch) => epoch + 1);
    setPending({});
    void refresh();
  };

  const act = async (key, body) => {
    if (mutation.current || leaving.current) return;
    begin(key);
    try {
      if (key === "join") await ensureIdentity();
      const next = await requestLobbyJson(`${base}/${key}`, { method: "POST", body });
      if (!leaving.current) setLobby(next.lobby ?? next);
    } catch (err) {
      if (!leaving.current) setError(err?.message || "Something went wrong.");
    } finally {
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
            expected: { settingsKey: confirmed.settingsKey, visibility: confirmed.visibility },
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
    if (leaving.current || (mutation.current && mutation.current !== "settings")) return;
    leaving.current = true;
    version.current += 1;
    queue.current = [];
    setPending({ [action]: true });
    departLobby({ lobbyId, action, accountId });
    navigate(destination);
  };

  const retryLoad = async () => {
    setPending({ load: true });
    await refresh();
    setPending({});
  };

  return {
    lobby,
    view,
    loadError,
    retryLoad,
    pending,
    error,
    join: () => act("join"),
    start: () => act("start"),
    updateSeat: (patch) => act("seat", patch),
    configure,
    close: () => exit("close"),
    leave: (destination) => exit("leave", destination),
  };
}
