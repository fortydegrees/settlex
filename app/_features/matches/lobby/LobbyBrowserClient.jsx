"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { SiteAccountControl } from "../../account/SiteAccountMenu";
import { LobbyBrowser } from "./LobbyBrowser";
import { ensureLobbyIdentity } from "./lobbyIdentity";

const LIST_REFRESH_MS = 5000;
const EMPTY_LISTS = { open: [], live: [] };

export function LobbyBrowserClient() {
  const router = useRouter();
  const [lists, setLists] = useState(EMPTY_LISTS);
  const [listsLoaded, setListsLoaded] = useState(false);
  const [listError, setListError] = useState("");
  const [retrying, setRetrying] = useState(false);
  const [createPending, setCreatePending] = useState(false);
  const [createError, setCreateError] = useState("");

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

  // Opens a public Duel lobby; the host changes rules and privacy inside it.
  // A visitor without an account gets a generated guest name, as Play a
  // Friend gives them on the homepage.
  const createLobby = async () => {
    setCreatePending(true);
    setCreateError("");
    try {
      await ensureLobbyIdentity({ generateName: true });
      const response = await fetch("/api/lobbies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visibility: "public" }),
      });
      const created = await response.json().catch(() => null);
      if (!response.ok) throw new Error(created?.error || "Failed to open a lobby.");
      router.push(created.lobbyUrl);
    } catch (err) {
      setCreateError(err?.message || "Failed to open a lobby.");
      setCreatePending(false);
    }
  };

  return (
    <LobbyBrowser
      accountControl={<SiteAccountControl />}
      lists={lists}
      listsLoaded={listsLoaded}
      listError={listError}
      retrying={retrying}
      createPending={createPending}
      createError={createError}
      onCreate={createLobby}
      onRetry={retry}
      onOpenLobby={(lobby, kind) => router.push(kind === "live" && lobby.gameMatchID ? `/g/${lobby.gameMatchID}` : lobby.lobbyUrl)}
    />
  );
}
