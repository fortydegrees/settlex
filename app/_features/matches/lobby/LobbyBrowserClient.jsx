"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { SiteAccountControl } from "../../account/SiteAccountMenu";
import { LobbyBrowser } from "./LobbyBrowser";
import { OpeningLobbyRoom } from "./OpeningLobbyRoom";
import { useLobbyCreation } from "./useLobbyCreation";

const LIST_REFRESH_MS = 5000;
const EMPTY_LISTS = { open: [], live: [] };

export function LobbyBrowserClient() {
  const router = useRouter();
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

  if (creation) {
    return <OpeningLobbyRoom creation={creation} visibility="public" accountControl={<SiteAccountControl />}
      onRetry={open} onBack={back} />;
  }

  return (
    <LobbyBrowser
      accountControl={<SiteAccountControl />}
      lists={lists}
      listsLoaded={listsLoaded}
      listError={listError}
      retrying={retrying}
      onCreate={open}
      onRetry={retry}
      onOpenLobby={(lobby, kind) => router.push(kind === "live" && lobby.gameMatchID ? `/g/${lobby.gameMatchID}` : lobby.lobbyUrl)}
    />
  );
}
