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
import { AccountPlaceholder, SiteAccountMenu } from "../../account/SiteAccountMenu";
import { ensurePlayAccount } from "../../account/accountSession";
import { useSiteAccount } from "../../account/useSiteAccount";
import { getCreatedLobby } from "./useLobbyCreation";
import { useLobbyRoom } from "./useLobbyRoom";

function LobbyMessage({ accountControl, title, body, onBack, onRetry, retrying }) {
  return (
    <PageFrame currentPath="/lobbies" width="narrow" account={accountControl}>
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
  const account = useSiteAccount();
  const accountControl = account.accountReady || account.hasIdentity
    ? <SiteAccountMenu account={account} /> : <AccountPlaceholder />;
  const [notice, setNotice] = useState("");
  const navigate = useCallback((path) => router.push(path), [router]);
  useEffect(() => { router.prefetch("/"); }, [router]);

  const room = useLobbyRoom({
    lobbyId,
    initialLobby: getCreatedLobby(lobbyId),
    ensureIdentity: ensurePlayAccount,
    navigate,
    accountId: account.account?.id,
  });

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
      return <LobbyMessage accountControl={accountControl} title="Lobby not found" body="Check the link, or ask for a new one." onBack={() => router.push("/")} />;
    }
    if (room.loadError) {
      return <LobbyMessage accountControl={accountControl} title="Couldn’t open the lobby" body="Check your connection and try again."
        onRetry={room.retryLoad} retrying={Boolean(room.pending.load)} />;
    }
    return <LobbyMessage accountControl={accountControl} title="Opening the lobby…" />;
  }
  if (room.view === "playing" || room.view === "spectating") {
    return <LobbyMessage accountControl={accountControl} title={room.view === "playing" ? "Starting your game…" : "Opening the game…"} body={room.error || null} />;
  }

  return (
    <LobbyRoom
      accountControl={accountControl}
      lobby={room.lobby}
      playerName={account.identity.name}
      pending={room.pending}
      error={room.error}
      notice={notice}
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
