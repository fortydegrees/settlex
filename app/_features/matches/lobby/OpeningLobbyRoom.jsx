"use client";

import { useEffect, useState } from "react";
import { LOBBY_PRESETS } from "../../../../lib/shared/lobbySettings";
import { useLobbyPagePresence } from "./useLobbyPagePresence";
import { LobbyRoom } from "./LobbyRoom";

export function OpeningLobbyRoom({ creation, visibility, account, accountControl, onRetry, onBack }) {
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

  return <LobbyRoom lobby={lobby} accountControl={accountControl} creation={{ ...creation, showProgress }}
    error={creation.error} onRetryCreation={onRetry} onBack={onBack} />;
}
