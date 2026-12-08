"use client";

import { useState } from "react";
import { AlertDialog } from "../../../ui/AlertDialog";
import { Banner } from "../../../ui/Banner";
import { Button } from "../../../ui/Button";
import { PageFrame } from "../../../ui/PageFrame";
import { Panel } from "../../../ui/Panel";
import { Popover } from "../../../ui/Popover";
import { SwatchPicker } from "../../../ui/SwatchPicker";
import { PlayerAvatarEmoji } from "../../account/PlayerAvatarEmoji";
import { PLAYER_COLOR_OPTIONS, getPlayerColorOption } from "../../theme/playerColors";
import { colorsConflict } from "../../theme/playerColorsInGame";
import { InviteLinkField } from "./InviteLinkField";
import { LobbySettingsPanel } from "./LobbySettingsPanel";
import {
  describeLobbyStatus,
  describeLobbyVisibility,
  resolveLobbyView,
} from "./lobbyPresentation";

function SeatAvatar({ seat }) {
  if (!seat) {
    return (
      <span aria-hidden="true"
        className="flex h-ui-10 w-ui-10 shrink-0 items-center justify-center rounded-pill border-2 border-dashed border-edge type-label text-ink-muted">
        +
      </span>
    );
  }
  return (
    <span aria-hidden="true"
      className={`flex h-ui-10 w-ui-10 shrink-0 items-center justify-center rounded-pill type-section bg-gradient-to-t ${getPlayerColorOption(seat.color).gradient}`}>
      <PlayerAvatarEmoji emoji={seat.emoji || seat.name?.slice(0, 1) || "?"} />
    </span>
  );
}

function ColourPicker({ seat, seats, disabled, onPick }) {
  const [open, setOpen] = useState(false);
  const others = seats.filter((other) => !other.isYou).map((other) => other.color);
  const options = PLAYER_COLOR_OPTIONS.map((option) => ({
    ...option,
    disabled: others.some((color) => colorsConflict(color, option.id)),
  }));
  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      align="end"
      triggerAriaLabel="Change your colour"
      triggerClassName="settlehex-ui-button-subtle flex min-h-[2.75rem] items-center gap-ui-2 rounded-pill px-ui-3 type-action-small"
      triggerContent={
        <>
          <span aria-hidden="true" className={`h-ui-4 w-ui-4 rounded-pill ${getPlayerColorOption(seat.color).swatch}`} />
          <span aria-hidden="true" className="md:hidden">Colour</span>
        </>
      }
    >
      <p className="px-ui-1 type-caption text-ink-secondary">Colours too close to your opponent&apos;s are greyed out.</p>
      <SwatchPicker
        options={options}
        value={seat.color}
        disabled={disabled}
        onChange={(color) => {
          setOpen(false);
          if (color !== seat.color) onPick(color);
        }}
      />
    </Popover>
  );
}

function SeatTags({ seat }) {
  const tags = [seat.isHost ? "Host" : null, seat.isYou ? "You" : null, seat.away ? "Away" : null].filter(Boolean);
  return <div className="truncate type-caption text-ink-secondary">{tags.join(" · ") || "Player"}</div>;
}

function ReadyChip({ ready }) {
  return (
    <span className={`shrink-0 rounded-pill px-ui-3 py-ui-1 type-label ${ready ? "bg-surface-positive text-ink-positive" : "settlehex-ui-inset text-ink-secondary"}`}>
      {ready ? "Ready" : "Not ready"}
    </span>
  );
}

function LobbySeat({ seat, seats, canPickColour, pending, onPickColour }) {
  return (
    <li className="settlehex-ui-inset flex min-h-[4.5rem] min-w-0 items-center gap-ui-3 px-ui-4 py-ui-3">
      <SeatAvatar seat={seat} />
      <div className="min-w-0 flex-1">
        <div title={seat?.name} className={`truncate type-action ${seat ? "text-ink-primary" : "text-ink-secondary"}`}>
          {seat ? seat.name : "Open seat"}
        </div>
        {seat ? (
          <div className="mt-ui-1 flex flex-wrap items-center gap-ui-2">
            <SeatTags seat={seat} />
            {!seat.isHost ? <ReadyChip ready={seat.ready} /> : null}
          </div>
        ) : <div className="type-caption text-ink-secondary">Waiting for a player</div>}
      </div>
      {seat?.isYou && canPickColour ? (
        <ColourPicker seat={seat} seats={seats} disabled={pending} onPick={onPickColour} />
      ) : null}
    </li>
  );
}

function SeatList({ lobby, canPickColour, pending, onPickColour }) {
  const slots = Array.from({ length: lobby.seatCount }, (_, index) => lobby.seats[index] ?? null);
  return (
    <section aria-labelledby="lobby-seats-heading" className="grid gap-ui-3">
      <h2 id="lobby-seats-heading" className="settlehex-ui-heading">
        Players {lobby.seats.length}/{lobby.seatCount}
      </h2>
      <ul className="grid gap-ui-3">
        {slots.map((seat, index) => (
          <LobbySeat key={seat ? `${seat.name}-${index}` : `open-${index}`} seat={seat} seats={lobby.seats}
            canPickColour={canPickColour} pending={pending} onPickColour={onPickColour} />
        ))}
      </ul>
    </section>
  );
}

export function LobbyRoom({
  lobby,
  playerName = "",
  pending = {},
  error = "",
  notice = "",
  onJoin,
  onStart,
  onConfigure,
  onUpdateSeat,
  onClose,
  onLeave,
  onBack,
  onBrowse,
  accountControl = null,
  creation = null,
  onRetryCreation,
}) {
  const [confirmClose, setConfirmClose] = useState(false);
  const view = resolveLobbyView(lobby);
  const isClosed = view === "closed";
  const isSeated = view === "host" || view === "guest";
  const isFull = (lobby?.seats?.length ?? 0) >= (lobby?.seatCount ?? 2);
  const you = lobby?.seats?.find((seat) => seat.isYou) ?? null;
  const guests = (lobby?.seats ?? []).filter((seat) => !seat.isHost);
  const busy = Object.values(pending).some(Boolean);
  const blocked = Boolean(pending.join || pending.start || pending.seat || pending.close || pending.leave || lobby.starting);
  const creationStatus = creation?.pending ? "Opening your lobby…" : "The lobby couldn’t be opened.";
  const initialising = Boolean(creation);
  const departing = pending.close || pending.leave;
  const eyebrow = isClosed ? "Lobby closed" : `${describeLobbyVisibility(lobby?.visibility)} lobby`;
  const title = isClosed ? "This lobby has closed" : view === "visitor" ? "Join the game" : "Game lobby";

  const requestClose = () => {
    if (guests.length > 0) setConfirmClose(true);
    else onClose?.();
  };

  return (
    // A lobby belongs to the Lobbies section, private ones included, so the
    // site header points back there and to Play.
    <PageFrame currentPath="/lobbies" account={accountControl}>
      <Panel bodyClassName="grid gap-ui-6 p-ui-5 sm:p-ui-6">
        <header className="grid gap-ui-2">
          <div className="settlehex-ui-label">{eyebrow}</div>
          <h1 className="type-title text-ink-primary">{title}</h1>
          <p role="status" className="type-body-small text-ink-secondary">{initialising ? creationStatus : describeLobbyStatus(lobby)}</p>
        </header>

        <Banner show={Boolean(notice)} variant="neutral" title={notice} />

        {!isClosed && lobby ? (
          <div className="grid gap-ui-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
            <div className="grid content-start gap-ui-5">
              <SeatList lobby={lobby} canPickColour={isSeated && !initialising} pending={busy || lobby.starting} onPickColour={(color) => onUpdateSeat?.({ color })} />
              {isSeated && lobby.id ? <InviteLinkField path={`/lobby/${lobby.id}`} /> : null}
            </div>
            <LobbySettingsPanel lobby={lobby} canEdit={view === "host"} pending={initialising || blocked} onConfigure={onConfigure} />
          </div>
        ) : null}

        <Banner show={Boolean(error)} variant="danger" title="Lobby error" body={error} />

        {view === "visitor" && !isFull ? (
          <div className="flex flex-wrap items-center justify-between gap-ui-3">
            <p className="type-body-small text-ink-secondary">
              {playerName ? `Joining as ${playerName}` : "You’ll join with a generated guest profile."}
            </p>
            <Button size="lg" pending={Boolean(pending.join)} pendingLabel="Joining…" onClick={onJoin}>
              Join game
            </Button>
          </div>
        ) : null}

        {initialising ? (
          creation.error ? (
            <footer className="flex flex-wrap gap-ui-3 border-t border-edge-subtle pt-ui-5">
              <Button variant="ghost" onClick={onBack}>Back</Button>
              <Button onClick={onRetryCreation}>Try again</Button>
            </footer>
          ) : null
        ) : (
          <footer className="flex flex-col-reverse gap-ui-3 border-t border-edge-subtle pt-ui-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col-reverse gap-ui-2 sm:flex-row">
              {isSeated ? (
                <>
                  <Button variant="ghost" pending={Boolean(pending.leave)} pendingLabel="Leaving…"
                    disabled={blocked && !pending.leave} onClick={() => onLeave?.("/")}>
                    Leave lobby
                  </Button>
                  {view === "host" && guests.length > 0 ? (
                    <Button variant="ghost" pending={Boolean(pending.close)} pendingLabel="Closing…"
                      disabled={blocked && !pending.close} onClick={requestClose}>
                      Close lobby
                    </Button>
                  ) : null}
                </>
              ) : (
                <Button variant="ghost" onClick={onBack}>Back to home</Button>
              )}
            </div>
            {view === "host" ? (
              <Button size="lg" pending={Boolean(pending.start || lobby.starting)} pendingLabel="Starting…"
                disabled={departing || !pending.start && !lobby.starting && (!lobby.canStart || busy)} onClick={onStart}>
                Start game
              </Button>
            ) : view === "guest" ? (
              <Button size="lg" variant={you?.ready ? "secondary" : "primary"} pending={Boolean(pending.seat || lobby.starting)}
                pendingLabel={lobby.starting ? "Starting…" : "Saving…"}
                disabled={departing} onClick={() => onUpdateSeat?.({ ready: !you?.ready, settingsKey: lobby.settingsKey })}>
                {you?.ready ? "Not ready" : "I'm ready"}
              </Button>
            ) : isClosed || (view === "visitor" && isFull) ? (
              <Button size="lg" onClick={onBrowse}>Find a lobby</Button>
            ) : null}
          </footer>
        )}
      </Panel>

      <AlertDialog
        open={confirmClose}
        onOpenChange={setConfirmClose}
        title="Close this lobby?"
        description={`${guests.map((seat) => seat.name).join(" and ")} will lose their seat. To keep the lobby going without you, use Leave lobby and they become the host.`}
        confirmLabel="Close lobby"
        cancelLabel="Keep it open"
        onConfirm={onClose}
      />
    </PageFrame>
  );
}
