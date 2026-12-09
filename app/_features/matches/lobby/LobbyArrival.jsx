"use client";

import { PageFrame } from "../../../ui/PageFrame";
import { Panel } from "../../../ui/Panel";
import { LobbyRoom } from "./LobbyRoom";
import styles from "./LobbyRoom.module.css";

// A public listing has enough information to draw the room, but carries no
// viewer permissions. Only the room API can grant a seat or enable actions.
export function LobbyArrival({ listing, accountControl }) {
  if (listing?.settings && Array.isArray(listing.players)) {
    const lobby = {
      ...listing,
      status: "open",
      visibility: "public",
      seats: listing.players.map((player, index) => ({ ...player, isHost: index === 0 })),
    };
    return <LobbyRoom lobby={lobby} accountControl={accountControl} arrivalPreview />;
  }

  return <PageFrame currentPath="/lobbies" width="wide" className={styles.roomPage} account={accountControl}>
    <div className={styles.roomLayout} aria-busy="true" aria-label="Game lobby">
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
