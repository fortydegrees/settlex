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
import { LobbyBrowser } from "./LobbyBrowser";
import { OpeningLobbyRoom } from "./OpeningLobbyRoom";
import { useLobbyCreation } from "./useLobbyCreation";

const LIST_REFRESH_MS = 5000;
const EMPTY_LISTS = { open: [], live: [], mine: [] };

export function LobbyBrowserClient({ initialAccount, initialLists }) {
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
  const [lists, setLists] = useState(initialLists ?? EMPTY_LISTS);
  const [listsLoaded, setListsLoaded] = useState(Boolean(initialLists));
  const [listError, setListError] = useState("");
  const [retrying, setRetrying] = useState(false);
  const { creation, open, back } = useLobbyCreation("public");

  const listRequest = useRef(null);
  const accountId = account.account?.id;
  const listOwner = useRef(initialAccount?.id);
  const departure = useSyncExternalStore(subscribeLobbyDeparture, getLobbyDeparture, () => null);
  const refreshLists = useCallback(async () => {
    if (listRequest.current) return;
    const request = new AbortController();
    listRequest.current = request;
    try {
      const response = await fetch("/api/lobbies", { cache: "no-store", signal: request.signal });
      const body = await response.json().catch(() => null);
      if (request.signal.aborted) return;
      if (!response.ok) throw new Error(body?.error || "Failed to load lobbies.");
      setLists({ open: body?.open ?? [], live: body?.live ?? [], mine: body?.mine ?? [] });
      setListsLoaded(true);
      setListError("");
    } catch (err) {
      if (request.signal.aborted) return;
      setListError(err?.message || "Failed to load lobbies.");
    } finally {
      if (listRequest.current === request) listRequest.current = null;
    }
  }, []);

  useEffect(() => {
    if (listOwner.current !== accountId) {
      listOwner.current = accountId;
      setLists(EMPTY_LISTS);
      setListsLoaded(false);
    }
    void refreshLists();
    window.addEventListener("focus", refreshLists);
    const interval = setInterval(refreshLists, LIST_REFRESH_MS);
    return () => {
      listRequest.current?.abort();
      listRequest.current = null;
      clearInterval(interval);
      window.removeEventListener("focus", refreshLists);
    };
  }, [accountId, departure, refreshLists]);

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
