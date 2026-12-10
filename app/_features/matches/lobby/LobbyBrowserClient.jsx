"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "../../../ui/Button";
import { Dialog } from "../../../ui/Dialog";
import { AccountPlaceholder, SiteAccountMenu } from "../../account/SiteAccountMenu";
import { useSiteAccount } from "../../account/useSiteAccount";
import { LobbyRoomClient } from "./LobbyRoomClient";
import { useTableNavigation } from "./TableNavigation";
import { getLobbyDeparture, subscribeLobbyDeparture } from "./lobbyDeparture";
import { fetchDirectory, rememberDirectory } from "./lobbyDirectorySnapshot";
import { LobbyBrowser } from "./LobbyBrowser";
import { OpeningLobbyRoom } from "./OpeningLobbyRoom";
import { useLobbyCreation } from "./useLobbyCreation";

const LIST_REFRESH_MS = 5000;
const EMPTY_LISTS = { open: [], live: [], mine: [] };

export function LobbyBrowserClient({ initialAccount, initialLists, returnLists }) {
  const router = useRouter();
  const openTable = useTableNavigation();
  const account = useSiteAccount({ initialAccount, refreshOnChange: true });
  const accountControl = initialAccount !== undefined || account.accountReady || account.hasIdentity
    ? <SiteAccountMenu account={account} /> : <AccountPlaceholder />;
  const notice = useSearchParams().get("notice");
  const kicked = notice === "kicked" || notice === "final-kick";
  const dismissNotice = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete("notice");
    window.history.replaceState(null, "", url);
  };
  const [lists, setLists] = useState(initialLists ?? returnLists ?? EMPTY_LISTS);
  const [listsLoaded, setListsLoaded] = useState(Boolean(initialLists ?? returnLists));
  const [listError, setListError] = useState("");
  const [retrying, setRetrying] = useState(false);
  const { creation, open, back } = useLobbyCreation("public");

  const listRequest = useRef(null);
  const accountId = account.account?.id;
  const listOwner = useRef(initialAccount?.id);
  const departure = useSyncExternalStore(subscribeLobbyDeparture, getLobbyDeparture, () => null);
  // The server-rendered first visit can be followed immediately by a room visit.
  useEffect(() => {
    if (initialLists) rememberDirectory(initialLists, initialAccount?.id);
  }, [initialLists, initialAccount?.id]);
  const waitingForLeave = departure?.status === "pending" && departure.accountId === accountId;
  const refreshLists = useCallback(async () => {
    if (listRequest.current) return;
    const request = new AbortController();
    listRequest.current = request;
    try {
      const result = await fetchDirectory(request.signal);
      if (request.signal.aborted) return;
      rememberDirectory(result.lists, result.accountId);
      setLists(result.accountId === (accountId ?? null) ? result.lists : { ...result.lists, mine: [] });
      setListsLoaded(true);
      setListError("");
    } catch (err) {
      if (request.signal.aborted) return;
      setListError(err?.message || "Failed to load lobbies.");
    } finally {
      if (listRequest.current === request) listRequest.current = null;
    }
  }, [accountId]);

  useEffect(() => {
    if (listOwner.current !== accountId) {
      listOwner.current = accountId;
      setLists(EMPTY_LISTS);
      setListsLoaded(false);
    }
    if (waitingForLeave) return;
    void refreshLists();
    window.addEventListener("focus", refreshLists);
    const interval = setInterval(refreshLists, LIST_REFRESH_MS);
    return () => {
      listRequest.current?.abort();
      listRequest.current = null;
      clearInterval(interval);
      window.removeEventListener("focus", refreshLists);
    };
  }, [accountId, waitingForLeave, refreshLists]);

  const retry = async () => {
    setRetrying(true);
    await refreshLists();
    setRetrying(false);
  };

  const openLobby = (lobby, kind) => {
    if (kind === "open" && openTable) {
      openTable(lobby.lobbyUrl, <LobbyRoomClient key={lobby.id} lobbyId={lobby.id} listing={lobby} initialAccount={account.account} />);
    } else {
      router.push(kind === "live" && lobby.gameMatchID ? `/g/${lobby.gameMatchID}` : lobby.lobbyUrl);
    }
  };

  if (creation) {
    return <OpeningLobbyRoom creation={creation} visibility="public" account={account.account} accountControl={accountControl}
      onRetry={open} onBack={back} />;
  }

  return (
    <>
      <LobbyBrowser
        key={listOwner.current ?? "signed-out"}
        accountControl={accountControl}
        lists={lists}
        listsLoaded={listsLoaded}
        leaving={waitingForLeave}
        listError={listError}
        retrying={retrying}
        onCreate={open}
        onRetry={retry}
        onOpenLobby={openLobby}
      />
      <Dialog open={kicked} title="You were kicked from the lobby"
        description={notice === "final-kick" ? "This was your second kick. You can’t rejoin this lobby." : "You can use the invite to rejoin once."}
        onOpenChange={(open) => { if (!open) dismissNotice(); }}
        actions={<Button onClick={dismissNotice}>Got it</Button>} />
    </>
  );
}
