"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LobbyBrowser } from "./LobbyBrowser";
import { ensureLobbyIdentity, loadLobbyAccount } from "./lobbyIdentity";

const LIST_REFRESH_MS = 5000;
const EMPTY_LISTS = { open: [], live: [] };

export function LobbyBrowserClient() {
  const router = useRouter();
  const [account, setAccount] = useState(null);
  const [username, setUsername] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const [presetId, setPresetId] = useState("duel");
  const [createPending, setCreatePending] = useState(false);
  const [lists, setLists] = useState(EMPTY_LISTS);
  const [listsLoaded, setListsLoaded] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    loadLobbyAccount().then((response) => setAccount(response?.account ?? null)).catch(() => {});
  }, []);

  const refreshLists = useCallback(async () => {
    try {
      const response = await fetch("/api/lobbies", { cache: "no-store" });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error || "Failed to load lobbies.");
      setLists({ open: body?.open ?? [], live: body?.live ?? [] });
    } catch (err) {
      setError(err?.message || "Failed to load lobbies.");
    } finally {
      setListsLoaded(true);
    }
  }, []);

  useEffect(() => {
    void refreshLists();
    const interval = setInterval(refreshLists, LIST_REFRESH_MS);
    return () => clearInterval(interval);
  }, [refreshLists]);

  const createLobby = async (event) => {
    event.preventDefault();
    setCreatePending(true);
    setError("");
    try {
      await ensureLobbyIdentity({ username });
      const response = await fetch("/api/lobbies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visibility: isPrivate ? "private" : "public", preset: presetId }),
      });
      const created = await response.json().catch(() => null);
      if (!response.ok) throw new Error(created?.error || "Failed to create a lobby.");
      router.push(created.lobbyUrl);
    } catch (err) {
      setError(err?.message || "Failed to create a lobby.");
      setCreatePending(false);
    }
  };

  return (
    <LobbyBrowser
      account={account}
      username={username}
      onUsernameChange={setUsername}
      isPrivate={isPrivate}
      onPrivateChange={setIsPrivate}
      presetId={presetId}
      onPresetChange={setPresetId}
      createPending={createPending}
      onCreate={createLobby}
      lists={lists}
      listsLoaded={listsLoaded}
      error={error}
      onOpenLobby={(lobby, kind) => router.push(kind === "live" && lobby.gameMatchID ? `/g/${lobby.gameMatchID}` : lobby.lobbyUrl)}
    />
  );
}
