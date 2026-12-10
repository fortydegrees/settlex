"use client";

import { useEffect } from "react";
import { registerLobbyUnloadWarning } from "../room/matchUnloadWarning";
import { requestLobbyJson } from "./lobbyRequests";

// Use only the confirmed visit, including while a newly created lobby navigates.
export function useLobbyPagePresence(lobby) {
  const lobbyId = lobby?.id;
  const status = lobby?.status;
  const seated = lobby?.viewer?.seated;
  useEffect(() => registerLobbyUnloadWarning(window, status, seated), [status, seated]);

  const seatKey = status === "open"
    ? lobby.viewer?.reconnectSeatKey ?? lobby.seats.find((seat) => seat.isYou)?.seatKey
    : null;

  useEffect(() => {
    if (seatKey) return registerLobbyPage(lobbyId, seatKey);
  }, [lobbyId, seatKey]);
}

// The preview and routed room can own the same server-issued seat in one tab.
const pagesBySeat = new Map();

export function registerLobbyPage(lobbyId, seatKey) {
  let page = pagesBySeat.get(seatKey);
  if (!page) {
    page = { owners: 0, close: openLobbyPage(lobbyId, seatKey) };
    pagesBySeat.set(seatKey, page);
  }
  page.owners++;
  return () => {
    page.owners--;
    // React runs the old cleanup and new setup in the same commit. Give the
    // room a chance to take over before declaring an actual route departure.
    queueMicrotask(() => {
      if (page.owners || pagesBySeat.get(seatKey) !== page) return;
      pagesBySeat.delete(seatKey);
      page.close();
    });
  };
}

function openLobbyPage(lobbyId, seatKey) {
  let pageId;
  const report = (open) => {
    if (!pageId) return;
    void requestLobbyJson(`/api/lobbies/${encodeURIComponent(lobbyId)}/presence`, {
      method: "POST", keepalive: !open, body: { seatKey, pageId, open },
    }).catch(() => {}); // A lost departure still falls back to the seat timeout.
  };
  const arrive = () => {
    if (pageId) return;
    pageId = crypto.randomUUID();
    report(true);
  };
  const depart = () => {
    report(false);
    pageId = null;
  };
  arrive();
  const heartbeat = window.setInterval(() => report(true), 60_000);
  window.addEventListener("pagehide", depart);
  window.addEventListener("pageshow", arrive);
  return () => {
    window.clearInterval(heartbeat);
    window.removeEventListener("pagehide", depart);
    window.removeEventListener("pageshow", arrive);
    depart();
  };
}
