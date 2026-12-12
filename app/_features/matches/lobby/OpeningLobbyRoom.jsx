"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { LobbyRoomClient } from "./LobbyRoomClient";
import { useTableNavigation } from "./TableNavigation";
import { LOBBY_PRESETS } from "../../../../lib/shared/lobbySettings";
import { useLobbyPagePresence } from "./useLobbyPagePresence";
import { LobbyRoom } from "./LobbyRoom";

export function OpeningLobbyRoom({ creation, visibility, account, accountControl }) {
  const router = useRouter();
  const openTable = useTableNavigation();
  const opened = useRef(null);
  useLobbyPagePresence(creation.lobby);
  const [showProgress, setShowProgress] = useState(false);
  useEffect(() => {
    if (!creation.pending) {
      setShowProgress(false);
      return;
    }
    const timer = setTimeout(() => setShowProgress(true), 500);
    return () => clearTimeout(timer);
  }, [creation.pending]);

  useLayoutEffect(() => {
    if (!creation.lobbyUrl || opened.current === creation.lobbyUrl) return;
    opened.current = creation.lobbyUrl;
    if (openTable) {
      openTable(creation.lobbyUrl, <LobbyRoomClient lobbyId={creation.lobby.id}
        initialAccount={creation.account} initialLobby={creation.lobby} />);
    } else {
      router.push(creation.lobbyUrl);
    }
  }, [creation, openTable, router]);

  const host = creation.account ?? account;
  const lobby = creation.lobby ?? {
    id: null,
    status: "open",
    visibility,
    seatCount: 2,
    seats: [{
      name: host?.currentUsername,
      emoji: host?.avatarEmoji,
      color: host?.avatarColor,
      isHost: true,
      isYou: true,
    }],
    viewer: { seated: true, isHost: true },
    settings: LOBBY_PRESETS.duel,
    preset: "duel",
    basePreset: "duel",
  };

  return <LobbyRoom lobby={lobby} accountControl={accountControl} creation={{ ...creation, showProgress }} />;
}
