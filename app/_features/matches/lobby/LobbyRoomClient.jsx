"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Panel } from "../../../ui/Panel";
import { PageFrame } from "../../../ui/PageFrame";
import { loadUiCue, playUiCue } from "../../../ui/uiCues";
import { playPressSound } from "../../../ui/pressSounds";
import { getChatMessageCueDecision } from "../../game/effects/chatMessageCue";
import { ChatMuteContext, useChatMutes } from "../../game/feed/PlayerChatMenu";
import { tabAttention } from "../../../../lib/client/tabAttention.js";
import { detectLobbyArrival, isFreshLobbyStart } from "./lobbyPresentation";
import { useMatchOpening } from "../room/MatchOpeningProvider";
import { prepareOpeningSound, queueMatchOpening } from "../room/matchOpening";
import { LobbyMatchDeparture, measureLobbySettlements } from "./LobbyMatchDeparture";
import { directoryForReturn, fetchDirectory, hasDirectoryFor, rememberDirectory } from "./lobbyDirectorySnapshot";
import { LobbyBrowserClient } from "./LobbyBrowserClient";
import { useTableNavigation } from "./TableNavigation";
import { LobbyArrival, lobbyFromListing } from "./LobbyArrival";
import { LobbyMessage } from "./LobbyMessage";
import { LobbyRoom } from "./LobbyRoom";
import { AccountPlaceholder, SiteAccountMenu } from "../../account/SiteAccountMenu";
import { ensurePlayAccount } from "../../account/accountSession";
import { useSiteAccount } from "../../account/useSiteAccount";
import { getCreatedLobby } from "./useLobbyCreation";
import { useLobbyRoom } from "./useLobbyRoom";

export function LobbyRoomClient({ lobbyId, listing, claimOnOpen = false, initialAccount, initialLobby = null }) {
  const router = useRouter();
  const account = useSiteAccount({ initialAccount });
  const accountControl = initialAccount !== undefined || account.accountReady || account.hasIdentity
    ? <SiteAccountMenu account={account} /> : <AccountPlaceholder />;
  const [notice, setNotice] = useState("");
  const openTable = useTableNavigation();
  const navigate = useCallback((path, departingRoom) => {
    if (path === "/lobbies" && openTable) {
      const lists = directoryForReturn(account.account?.id, departingRoom);
      if (lists && departingRoom) rememberDirectory(lists, account.account?.id);
      openTable(path, <LobbyBrowserClient initialAccount={account.account} returnLists={lists} />, { replace: true });
    } else {
      router.push(path);
    }
  }, [account.account, openTable, router]);
  useEffect(() => {
    router.prefetch("/lobbies");
    // Direct invites and Play a Friend can enter a room before visiting the directory.
    if (hasDirectoryFor(account.account?.id)) return;
    const request = new AbortController();
    void fetchDirectory(request.signal).then(({ lists, accountId }) => {
      if (!request.signal.aborted) rememberDirectory(lists, accountId);
    }).catch(() => {}); // A cold return still has the directory’s normal retry path.
    return () => request.abort();
  }, [account.account?.id, router]);

  const previousLobbyRef = useRef(null);
  const stageRef = useRef(null);
  const opening = useMatchOpening();
  const onGameStart = useCallback((started) => {
    if (!isFreshLobbyStart(previousLobbyRef.current, started)) return;
    const pieces = measureLobbySettlements(stageRef.current);
    queueMatchOpening(opening, started.gameMatchID,
      <LobbyMatchDeparture key={started.gameMatchID} pieces={pieces} />,
      `/lobby/${encodeURIComponent(lobbyId)}`);
  }, [opening, lobbyId]);

  const room = useLobbyRoom({
    lobbyId,
    initialLobby: initialLobby ?? (listing ? null : getCreatedLobby(lobbyId)),
    claimOnOpen,
    ensureIdentity: ensurePlayAccount,
    navigate,
    onGameStart,
    accountId: account.account?.id,
  });

  // A guest who inherits the lobby is told so once.
  const wasHostRef = useRef(null);
  useEffect(() => {
    const isHost = room.lobby?.viewer?.isHost;
    if (isHost == null || !room.lobby?.viewer?.seated) return;
    if (wasHostRef.current === false && isHost) setNotice("You’re now the host.");
    wasHostRef.current = isHost;
  }, [room.lobby]);

  const fullTable = room.confirmedLobby?.status === "open" && room.confirmedLobby.viewer?.seated &&
    room.confirmedLobby.seats.length === room.confirmedLobby.seatCount;
  useEffect(() => {
    if (fullTable) void prepareOpeningSound();
  }, [fullTable]);

  const chatCue = useRef(null);
  const chatMutes = useChatMutes(`lobby:${lobbyId}:${account.account?.id ?? "visitor"}`);
  useEffect(() => {
    const next = room.confirmedLobby;
    if (!next || next.status !== "open") return;
    const previous = previousLobbyRef.current;
    const sameRoom = previous?.id === next.id;
    previousLobbyRef.current = next;
    const { play, nextState } = getChatMessageCueDecision({
      chatMessages: (next.messages ?? []).filter((entry) => entry.kind !== "activity")
        .map(({ id, isYou, chatKey }) => ({ id, sender: isYou ? "self" : chatKey })),
      muted: chatMutes.muted,
      playerID: "self", now: Date.now(), prevState: sameRoom ? chatCue.current : null,
    });
    chatCue.current = nextState;
    if (!sameRoom) {
      void loadUiCue("chat:message");
      if (next.viewer?.isHost) void loadUiCue("lobby:join");
    }
    if (play) playUiCue("chat:message");
    if (sameRoom && (previous.settingsKey !== next.settingsKey || previous.visibility !== next.visibility)) {
      playPressSound("hi75-soft");
    }
    if (detectLobbyArrival(previous, next)) {
      playUiCue("lobby:join");
      tabAttention.request("player-joined");
    }
  }, [room.confirmedLobby, chatMutes]);

  useEffect(() => () => tabAttention.release("player-joined"), []);

  const kicked = room.view === "kicked";
  const canRejoin = room.lobby?.viewer?.canRejoin;
  const kickCount = room.lobby?.viewer?.kickCount;
  const returnToList = kicked && (previousLobbyRef.current?.id === lobbyId || kickCount >= 2);
  useEffect(() => {
    if (returnToList) router.replace(kickCount >= 2 ? "/lobbies?notice=final-kick" : "/lobbies?notice=kicked");
  }, [returnToList, kickCount, router]);

  if (returnToList) return null;
  const displayLobby = room.lobby ?? lobbyFromListing(listing, claimOnOpen ? null : account.account);
  if (!room.lobby) {
    if (room.loadError?.status === 404) {
      return <LobbyMessage accountControl={accountControl} variant="notFound" title="Lobby not found" body="Check the invite link." onBack={() => navigate("/lobbies")} />;
    }
    if (room.loadError) {
      return <LobbyMessage accountControl={accountControl} title="Couldn’t open the lobby" body="Check your connection and try again."
        onBack={() => navigate("/lobbies")} onRetry={room.retryLoad} retrying={Boolean(room.pending.load)} />;
    }
    if (!displayLobby) return <LobbyArrival accountControl={accountControl} />;
  }
  if (kicked) {
    return (
      <LobbyMessage accountControl={accountControl} variant="notFound"
        title={canRejoin ? "Rejoin this lobby?" : "This lobby is no longer open"}
        body={canRejoin ? "You can rejoin once." : null}
        onBack={() => router.replace("/lobbies")}
        onRetry={canRejoin ? room.rejoin : undefined} retrying={Boolean(room.pending.rejoin)}
        actionLabel="Rejoin lobby" pendingLabel="Rejoining…" error={room.error} />
    );
  }
  // Keep the real seats mounted and locked while /enter confirms the game.
  // Direct visits, spectators and failed entries retain their normal panel.
  const starting = !room.error && isFreshLobbyStart(previousLobbyRef.current, room.confirmedLobby);
  if ((room.view === "playing" && !starting) || room.view === "spectating") {
    return (
      <PageFrame currentPath="/lobbies" width="narrow" account={accountControl}>
        <Panel bodyClassName="grid gap-ui-4 p-ui-6">
          <h1 aria-live="polite" className="type-title text-ink-primary">
            {room.view === "playing" ? "Starting your game…" : "Opening the game…"}
          </h1>
          {room.error && <p role="alert" className="type-body-small text-ink-danger">{room.error}</p>}
        </Panel>
      </PageFrame>
    );
  }

  return <ChatMuteContext.Provider value={chatMutes}>
    <LobbyRoom
      accountControl={accountControl}
      stageRef={stageRef}
      lobby={starting
        ? { ...previousLobbyRef.current, seats: room.confirmedLobby.seats, starting: true }
        : displayLobby}
      arrivalPreview={!room.lobby}
      pending={room.pending}
      joining={!room.lobby || room.joining}
      error={room.error}
      onDismissError={room.dismissError}
      notice={notice}
      chatAccount={account.account}
      onSendMessage={room.lobby ? room.sendMessage : undefined}
      onJoin={room.join}
      onStart={room.start}
      onConfigure={room.configure}
      onUpdateSeat={room.updateSeat}
      onRemove={room.lobby ? room.remove : undefined}
      onLeave={room.leave}
      onBack={() => navigate("/lobbies", room.confirmedLobby)}
      onBrowse={() => (room.view === "closed" && room.lobby?.viewer?.seated ? room.leave() : router.push("/lobbies"))}
    />
  </ChatMuteContext.Provider>;
}
