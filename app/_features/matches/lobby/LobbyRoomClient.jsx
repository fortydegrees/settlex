"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Panel } from "../../../ui/Panel";
import { Button } from "../../../ui/Button";
import { PageFrame } from "../../../ui/PageFrame";
import { loadUiCue, playUiCue } from "../../../ui/uiCues";
import { tabAttention } from "../../../../lib/client/tabAttention.js";
import { detectLobbyArrival } from "./lobbyPresentation";
import { LobbyRoom } from "./LobbyRoom";
import { SiteAccountControl } from "../../account/SiteAccountMenu";
import { subscribeAccountChanged } from "../../account/accountEvents";
import { ensureLobbyIdentity, loadLobbyAccount } from "./lobbyIdentity";
import { useLobbyRoom } from "./useLobbyRoom";

function LobbyMessage({ title, body, onBack, onRetry, retrying }) {
  return (
    <PageFrame currentPath="/lobbies" width="narrow" account={<SiteAccountControl />}>
      <Panel bodyClassName="grid gap-ui-4 p-ui-6">
        <h1 className="type-title text-ink-primary">{title}</h1>
        {body ? <p className="type-body-small text-ink-secondary">{body}</p> : null}
        {onRetry ? (
          <div>
            <Button variant="secondary" pending={retrying} pendingLabel="Retrying…" onClick={onRetry}>
              Try again
            </Button>
          </div>
        ) : null}
        {onBack ? <div><Button type="button" variant="secondary" onClick={onBack}>Back to home</Button></div> : null}
      </Panel>
    </PageFrame>
  );
}

export function LobbyRoomClient({ lobbyId }) {
  const router = useRouter();
  const [account, setAccount] = useState(null);
  const [username, setUsername] = useState("");
  const [notice, setNotice] = useState("");

  // Loads who is viewing, and again whenever the header's account control
  // signs someone in or out.
  useEffect(() => {
    const load = () =>
      loadLobbyAccount()
        .then((response) => {
          const current = response?.account ?? null;
          setAccount(current);
          if (current?.currentUsername) setUsername(current.currentUsername);
        })
        .catch(() => {});
    void load();
    return subscribeAccountChanged(load);
  }, []);

  const navigate = useCallback((path) => router.push(path), [router]);
  const ensureIdentity = useCallback(async () => {
    const identity = await ensureLobbyIdentity({ username });
    if (identity?.account) setAccount(identity.account);
    return identity;
  }, [username]);

  const room = useLobbyRoom({ lobbyId, ensureIdentity, navigate });

  // A guest who inherits the lobby is told so once.
  const wasHostRef = useRef(null);
  useEffect(() => {
    const isHost = room.lobby?.viewer?.isHost;
    if (isHost == null || !room.lobby?.viewer?.seated) return;
    if (wasHostRef.current === false && isHost) setNotice("The host left. You're the host now.");
    wasHostRef.current = isHost;
  }, [room.lobby]);

  // The host hears someone take a seat, and a hidden tab says so in its title.
  const previousLobbyRef = useRef(null);
  useEffect(() => {
    const previous = previousLobbyRef.current;
    previousLobbyRef.current = room.lobby;
    if (room.lobby?.viewer?.isHost) void loadUiCue("lobby:join");
    if (!detectLobbyArrival(previous, room.lobby)) return;
    playUiCue("lobby:join");
    tabAttention.request("player-joined");
  }, [room.lobby]);

  useEffect(() => () => tabAttention.release("player-joined"), []);

  if (!room.lobby) {
    if (room.loadError?.status === 404) {
      return <LobbyMessage title="Lobby not found" body="Check the link, or ask for a new one." onBack={() => router.push("/")} />;
    }
    if (room.loadError) {
      return <LobbyMessage title="Couldn’t open the lobby" body="Check your connection and try again."
        onRetry={room.retryLoad} retrying={Boolean(room.pending.load)} />;
    }
    return <LobbyMessage title="Opening the lobby…" />;
  }
  if (room.view === "playing" || room.view === "spectating") {
    return <LobbyMessage title={room.view === "playing" ? "Starting your game…" : "Opening the game…"} body={room.error || null} />;
  }

  return (
    <LobbyRoom
      accountControl={<SiteAccountControl />}
      lobby={room.lobby}
      playerName={username}
      playerNameReadOnly={Boolean(account?.currentUsername)}
      pending={room.pending}
      error={room.error}
      notice={notice}
      onPlayerNameChange={setUsername}
      onJoin={room.join}
      onStart={room.start}
      onConfigure={room.configure}
      onUpdateSeat={room.updateSeat}
      onClose={room.close}
      onLeave={room.leave}
      onBack={() => router.push("/")}
      onBrowse={() => (room.view === "closed" && room.lobby?.viewer?.seated ? room.leave("/lobbies") : router.push("/lobbies"))}
    />
  );
}
