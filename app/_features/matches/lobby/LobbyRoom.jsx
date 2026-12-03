"use client";

import { Banner } from "../../../ui/Banner";
import { Button } from "../../../ui/Button";
import { Input } from "../../../ui/Input";
import { Panel } from "../../../ui/Panel";
import { SETTLEHEX_TABLE_BACKGROUND } from "../../theme/backgrounds";
import { getPlayerColorOption } from "../../theme/playerColors";
import { InviteLinkField } from "./InviteLinkField";
import {
  describeLobbyBoard,
  describeLobbyStatus,
  describeLobbyVisibility,
} from "./lobbyPresentation";

function SeatAvatar({ seat }) {
  if (!seat?.occupied) {
    return (
      <span
        aria-hidden="true"
        className="flex h-ui-10 w-ui-10 shrink-0 items-center justify-center rounded-pill border-2 border-dashed border-edge type-label text-ink-muted"
      >
        +
      </span>
    );
  }
  return (
    <span
      aria-hidden="true"
      className={`flex h-ui-10 w-ui-10 shrink-0 items-center justify-center rounded-pill type-section bg-gradient-to-t ${getPlayerColorOption(seat.avatar?.color).gradient}`}
    >
      {seat.avatar?.emoji || seat.name?.slice(0, 1) || "?"}
    </span>
  );
}

function LobbySeat({ seat, isYou }) {
  const tags = [seat.isHost ? "Host" : null, isYou ? "You" : null].filter(Boolean).join(" · ");
  return (
    <li className="settlehex-ui-inset flex min-h-[4.5rem] min-w-0 items-center gap-ui-3 px-ui-4 py-ui-3">
      <SeatAvatar seat={seat} />
      <div className="min-w-0">
        <div className={`truncate type-action ${seat.occupied ? "text-ink-primary" : "text-ink-secondary"}`}>
          {seat.occupied ? seat.name : "Open seat"}
        </div>
        <div className="type-caption text-ink-secondary">
          {seat.occupied ? tags || "Ready" : "Waiting for a player"}
        </div>
      </div>
    </li>
  );
}

function LobbyFacts({ lobbyState }) {
  const facts = [
    ["Game", "1v1 Duel"],
    ["Board", describeLobbyBoard(lobbyState?.boardSourceId)],
    ["Lobby", describeLobbyVisibility(lobbyState?.visibility)],
  ];
  return (
    <dl className="flex flex-wrap gap-ui-2">
      {facts.map(([term, value]) => (
        <div key={term} className="settlehex-ui-inset flex items-baseline gap-ui-2 rounded-pill px-ui-3 py-ui-1">
          <dt className="type-caption text-ink-secondary">{term}</dt>
          <dd className="type-label text-ink-primary">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function LobbyRoom({
  view,
  lobbyState,
  matchID,
  seatedPlayerID = null,
  playerName = "",
  playerNameReadOnly = false,
  pending = {},
  error = "",
  onPlayerNameChange,
  onJoin,
  onStart,
  onLeave,
  onBack,
  onBrowse,
}) {
  const isClosed = view === "closed";
  const isFull = lobbyState?.status === "full";
  const seats = lobbyState?.seats ?? [];
  const eyebrow = isClosed ? "Lobby closed" : `${describeLobbyVisibility(lobbyState?.visibility)} lobby`;
  const title = isClosed ? "This lobby has closed" : view === "visitor" ? "Join the game" : "Game lobby";

  return (
    <div className="min-h-screen text-ink-primary" style={{ background: SETTLEHEX_TABLE_BACKGROUND }}>
      <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col justify-center px-ui-4 py-ui-8">
        <Panel bodyClassName="grid gap-ui-6 p-ui-5 sm:p-ui-6">
          <header className="grid gap-ui-2">
            <div className="settlehex-ui-label">{eyebrow}</div>
            <h1 className="type-title text-ink-primary">{title}</h1>
            <p role="status" className="type-body-small text-ink-secondary">
              {describeLobbyStatus({ view, lobbyState })}
            </p>
          </header>

          {!isClosed ? (
            <>
              <LobbyFacts lobbyState={lobbyState} />
              <section aria-labelledby="lobby-seats-heading" className="grid gap-ui-3">
                <h2 id="lobby-seats-heading" className="settlehex-ui-heading">
                  Players {seats.filter((seat) => seat.occupied).length}/{seats.length}
                </h2>
                <ul className="grid gap-ui-3 sm:grid-cols-2">
                  {seats.map((seat) => (
                    <LobbySeat key={seat.id} seat={seat} isYou={seat.id === String(seatedPlayerID ?? "")} />
                  ))}
                </ul>
              </section>
              {view === "host" || view === "guest" ? <InviteLinkField path={`/g/${matchID}`} /> : null}
            </>
          ) : null}

          <Banner show={Boolean(error)} variant="danger" title="Lobby error" body={error} />

          {view === "visitor" && !isFull ? (
            <form className="grid gap-ui-3 sm:grid-cols-[1fr_auto] sm:items-end" onSubmit={onJoin}>
              <label className="grid gap-ui-2 type-label text-ink-secondary">
                Username
                <Input
                  value={playerName}
                  readOnly={playerNameReadOnly}
                  onChange={(event) => onPlayerNameChange?.(event.target.value)}
                  placeholder="Player"
                  autoComplete="nickname"
                  maxLength={28}
                  pattern="[A-Za-z0-9_]+"
                  title="Use English letters, numbers, and underscores only."
                  required
                />
              </label>
              <Button type="submit" size="lg" pending={pending.join} pendingLabel="Joining…" disabled={pending.join || !playerName.trim()}>
                Join game
              </Button>
            </form>
          ) : null}

          <footer className="flex flex-col-reverse gap-ui-3 border-t border-edge-subtle pt-ui-5 sm:flex-row sm:items-center sm:justify-between">
            {view === "host" || view === "guest" ? (
              <Button type="button" variant="ghost" size="md" pending={pending.leave} pendingLabel="Leaving…" disabled={pending.leave} onClick={onLeave}>
                {view === "host" ? "Close lobby" : "Leave lobby"}
              </Button>
            ) : (
              <Button type="button" variant="ghost" size="md" onClick={onBack}>Back to home</Button>
            )}
            {view === "host" ? (
              <Button type="button" size="lg" pending={pending.start} pendingLabel="Starting…" disabled={!isFull || pending.start} onClick={onStart}>
                Start game
              </Button>
            ) : isClosed || (view === "visitor" && isFull) ? (
              <Button type="button" size="lg" onClick={onBrowse}>Find a lobby</Button>
            ) : null}
          </footer>
        </Panel>
      </main>
    </div>
  );
}
