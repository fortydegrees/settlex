"use client";

import { LOBBY_PRESETS } from "../../../../lib/shared/lobbySettings";
import { LobbyRoom } from "./LobbyRoom";

export function OpeningLobbyRoom({ creation, visibility, account, accountControl, onRetry, onBack }) {
  const host = creation.account ?? account;
  const lobby = creation.lobby ?? {
    id: null,
    status: "open",
    visibility,
    seatCount: 2,
    seats: [{
      name: host?.currentUsername ?? "You",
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

  return <LobbyRoom lobby={lobby} accountControl={accountControl} creation={creation}
    error={creation.error} onRetryCreation={onRetry} onBack={onBack} />;
}
