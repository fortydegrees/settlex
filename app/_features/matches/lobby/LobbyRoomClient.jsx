"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Panel } from "../../../ui/Panel";
import { Button } from "../../../ui/Button";
import { SETTLEHEX_TABLE_BACKGROUND } from "../../theme/backgrounds";
import { LobbyRoom } from "./LobbyRoom";
import { ensureLobbyIdentity, loadLobbyAccount } from "./lobbyIdentity";
import { useLobbyRoom } from "./useLobbyRoom";

function LobbyMessage({ title, body, onBack }) {
  return (
    <div className="min-h-screen text-ink-primary" style={{ background: SETTLEHEX_TABLE_BACKGROUND }}>
      <main className="mx-auto flex min-h-screen w-full max-w-xl flex-col justify-center px-ui-4 py-ui-8">
        <Panel bodyClassName="grid gap-ui-4 p-ui-6">
          <h1 className="type-title text-ink-primary">{title}</h1>
          {body ? <p className="type-body-small text-ink-secondary">{body}</p> : null}
          {onBack ? <div><Button type="button" variant="secondary" onClick={onBack}>Back to home</Button></div> : null}
        </Panel>
      </main>
    </div>
  );
}

export function LobbyRoomClient({ lobbyId }) {
  const router = useRouter();
  const [account, setAccount] = useState(null);
  const [username, setUsername] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    loadLobbyAccount()
      .then((response) => {
        const current = response?.account ?? null;
        setAccount(current);
        if (current?.currentUsername) setUsername(current.currentUsername);
      })
      .catch(() => {});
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

  if (!room.lobby) {
    if (room.loadError?.status === 404) {
      return <LobbyMessage title="Lobby not found" body="Check the link, or ask for a new one." onBack={() => router.push("/")} />;
    }
    return <LobbyMessage title="Opening the lobby…" />;
  }
  if (room.view === "playing" || room.view === "spectating") {
    return <LobbyMessage title={room.view === "playing" ? "Starting your game…" : "Opening the game…"} body={room.error || null} />;
  }

  return (
    <LobbyRoom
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
