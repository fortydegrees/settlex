"use client";

import { useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Button } from "../../../ui/Button";
import { StatusBanner } from "../../../ui/StatusBanner";
import { departLobby, dismissLobbyDeparture, getLobbyDeparture, subscribeLobbyDeparture } from "./lobbyDeparture";

export function LobbyDepartureBanner() {
  const departure = useSyncExternalStore(subscribeLobbyDeparture, getLobbyDeparture, () => null);
  const router = useRouter();
  const started = departure?.status === "started";
  const error = departure?.status === "error";
  const closing = departure?.action === "close";
  const returnToLobby = () => {
    router.push(`/lobby/${encodeURIComponent(departure.lobbyId)}`);
    dismissLobbyDeparture();
  };

  return <StatusBanner
    show={error || started}
    overlay
    variant={started ? "neutral" : "danger"}
    title={started ? "Your game has started" : closing ? "Couldn’t confirm the lobby closed" : "Couldn’t confirm you left the lobby"}
    body={started ? "Your seat is still available." : departure?.message}
    actions={
      <>
        {error && (departure.accountId || departure.seatKey) ? (
          <Button variant="secondary" size="sm" onClick={() => departLobby(departure)}>Try again</Button>
        ) : null}
        <Button variant="secondary" size="sm" onClick={returnToLobby}>{started ? "Open game" : "Back to lobby"}</Button>
        <Button variant="ghost" size="sm" onClick={dismissLobbyDeparture}>Dismiss</Button>
      </>
    }
  />;
}
