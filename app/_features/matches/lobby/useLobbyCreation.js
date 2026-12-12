"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { readBrowserStorage, removeBrowserStorage, writeBrowserStorage } from "../../../../lib/client/browserStorage";
import { ensurePlayAccount } from "../../account/accountSession";
import { describeLobbyFailure, requestLobbyJson } from "./lobbyRequests";

const storageKeyFor = (visibility, accountId) => `settlehex:lobby:create:${visibility}:${accountId}`;

function readAttempt(key) {
  try {
    const stored = JSON.parse(readBrowserStorage(window.sessionStorage, key));
    if (typeof stored?.requestId === "string") return stored;
  } catch {
    // A blocked or malformed hint can be ignored.
  }
  return null;
}

let latestCreatedLobby;
export const getCreatedLobby = (id) => latestCreatedLobby?.lobby.id === id ? latestCreatedLobby.lobby : null;
export const clearCreatedLobby = (id) => {
  if (latestCreatedLobby?.lobby.id !== id) return;
  const { key, requestId } = latestCreatedLobby;
  latestCreatedLobby = null;
  try {
    if (readAttempt(key)?.requestId === requestId) removeBrowserStorage(window.sessionStorage, key);
  } catch {
    // The room has already opened.
  }
};

export function useLobbyCreation(visibility) {
  const [creation, setCreation] = useState(null);
  const attemptRef = useRef(null);

  useEffect(() => () => { attemptRef.current = null; }, []);

  const open = useCallback(async () => {
    const attempt = attemptRef.current ?? {};
    if (attempt.pending) return;
    attempt.pending = true;
    attemptRef.current = attempt;
    // A retry stays in the banner until the server confirms a room.
    setCreation((current) => ({ ...current, pending: true, account: attempt.account }));
    try {
      const { account } = await ensurePlayAccount();
      if (attemptRef.current !== attempt) return;
      const key = storageKeyFor(visibility, account.id);
      if (attempt.account?.id !== account.id || !attempt.requestId) {
        attempt.requestId = readAttempt(key)?.requestId ?? crypto.randomUUID();
      }
      attempt.account = account;
      setCreation((current) => ({ ...current, pending: true, account }));
      try {
        writeBrowserStorage(window.sessionStorage, key, JSON.stringify({ requestId: attempt.requestId }));
      } catch {
        // In-memory retries still work when storage is unavailable.
      }
      const created = await requestLobbyJson("/api/lobbies", {
        method: "POST",
        body: { visibility, requestId: attempt.requestId },
      });
      if (!created?.lobby?.id || !created?.lobbyUrl) throw new Error("Couldn't confirm the lobby was created.");
      if (attemptRef.current !== attempt) return;
      latestCreatedLobby = { lobby: created.lobby, key, requestId: attempt.requestId };
      setCreation({ account, lobby: created.lobby, lobbyUrl: created.lobbyUrl });
    } catch (error) {
      attempt.pending = false;
      if (attemptRef.current === attempt) {
        setCreation({ error: describeLobbyFailure(error, "Couldn’t open your lobby."), account: attempt.account });
      }
    }
  }, [visibility]);

  const dismiss = () => {
    if (!attemptRef.current?.pending) setCreation(null);
  };
  return { creation, open, dismiss };
}
