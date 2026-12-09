"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "../../../ui/Button";
import { Dialog } from "../../../ui/Dialog";
import { SiteAccountControl } from "../../account/SiteAccountMenu";
import { LobbyRoomClient } from "./LobbyRoomClient";
import { useTableNavigation } from "./TableNavigation";
import { LobbyBrowser } from "./LobbyBrowser";
import { OpeningLobbyRoom } from "./OpeningLobbyRoom";
import { useLobbyCreation } from "./useLobbyCreation";

const LIST_REFRESH_MS = 5000;
const EMPTY_LISTS = { open: [], live: [] };

export function LobbyBrowserClient() {
  const router = useRouter();
  const openTable = useTableNavigation();
  const notice = useSearchParams().get("notice");
  const kicked = notice === "kicked" || notice === "final-kick";
  const dismissNotice = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete("notice");
    window.history.replaceState(null, "", url);
  };
  const [lists, setLists] = useState(EMPTY_LISTS);
  const [listsLoaded, setListsLoaded] = useState(false);
  const [listError, setListError] = useState("");
  const [retrying, setRetrying] = useState(false);
  const { creation, open, back } = useLobbyCreation("public");

  const refreshLists = useCallback(async () => {
    try {
      const response = await fetch("/api/lobbies", { cache: "no-store" });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error || "Failed to load lobbies.");
      setLists({ open: body?.open ?? [], live: body?.live ?? [] });
      setListsLoaded(true);
      setListError("");
    } catch (err) {
      setListError(err?.message || "Failed to load lobbies.");
    }
  }, []);

  useEffect(() => {
    void refreshLists();
    const interval = setInterval(refreshLists, LIST_REFRESH_MS);
    return () => clearInterval(interval);
  }, [refreshLists]);

  const retry = async () => {
    setRetrying(true);
    await refreshLists();
    setRetrying(false);
  };

  const openLobby = (lobby, kind) => {
    if (kind === "open" && openTable) {
      openTable(lobby.lobbyUrl, <LobbyRoomClient key={lobby.id} lobbyId={lobby.id} listing={lobby} />);
    } else {
      router.push(kind === "live" && lobby.gameMatchID ? `/g/${lobby.gameMatchID}` : lobby.lobbyUrl);
    }
  };

  if (creation) {
    return <OpeningLobbyRoom creation={creation} visibility="public" accountControl={<SiteAccountControl />}
      onRetry={open} onBack={back} />;
  }

  return (
    <>
      <LobbyBrowser
        accountControl={<SiteAccountControl />}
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
