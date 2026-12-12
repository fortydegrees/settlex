"use client";

import { PageBack, PageFrame } from "../../../ui/PageFrame";
import { Panel } from "../../../ui/Panel";
import styles from "./LobbyRoom.module.css";

// A public listing has enough information to draw the room, but carries no
// viewer permissions. Only the room API can grant a seat or enable actions.
export function lobbyFromListing(listing, account) {
  if (!listing?.settings || !Array.isArray(listing.players)) return null;
  const seats = listing.players.map((player, index) => ({
    ...player, isHost: index === 0, isYou: player.name === account?.currentUsername,
  }));
  const ownSeat = seats.find((seat) => seat.isYou);
  return {
    ...listing,
    status: "open",
    visibility: listing.visibility ?? "public",
    seats,
    viewer: { seated: Boolean(ownSeat), isHost: Boolean(ownSeat?.isHost) },
  };
}

export function LobbyArrival({ accountControl }) {
  return <PageFrame currentPath="/lobbies" width="wide" className={styles.roomPage} account={accountControl}>
    <div className={`-mt-ui-4 ${styles.roomContent}`} aria-busy="true" aria-label="Game lobby">
      <PageBack label="Back to lobbies" disabled />
      <Panel bodyClassName="grid gap-ui-5 p-ui-4 sm:p-ui-6">
        <h1 className="type-page text-ink-primary">Game lobby</h1>
        <div aria-hidden="true" className={styles.stage} data-seats="2">
          <div className="settlehex-ui-skeleton h-24 rounded-panel" />
          <span className={styles.versus}><span className="type-action">VS</span></span>
          <div className="settlehex-ui-skeleton h-24 rounded-panel" />
        </div>
      </Panel>
    </div>
  </PageFrame>;
}
