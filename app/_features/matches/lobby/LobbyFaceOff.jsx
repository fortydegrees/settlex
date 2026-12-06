"use client";

/* eslint-disable @next/next/no-img-element -- shipped game-piece SVGs are already sized. */
import { useState } from "react";
import { CheckIcon, PlusIcon } from "@heroicons/react/20/solid";
import { Popover } from "../../../ui/Popover";
import { SwatchPicker } from "../../../ui/SwatchPicker";
import { getPieceSvgPath } from "../../theme/pieceAssets";
import { PLAYER_COLOR_OPTIONS, getPlayerColorOption } from "../../theme/playerColors";
import { colorsConflict } from "../../theme/playerColorsInGame";
import { CopyInviteButton } from "./CopyInviteButton";
import styles from "./LobbyRoom.module.css";

const colourName = (id) => (id ? `${id.charAt(0).toUpperCase()}${id.slice(1)}` : "Colour");

function ColourPicker({ seat, seats, disabled, onPick }) {
  const [open, setOpen] = useState(false);
  const colour = getPlayerColorOption(seat.color);
  const others = seats.filter((other) => !other.isYou).map((other) => other.color);
  const options = PLAYER_COLOR_OPTIONS.map((option) => ({
    ...option,
    disabled: others.some((color) => colorsConflict(color, option.id)),
  }));
  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      align="start"
      triggerAriaLabel={`Your colour: ${colourName(colour.id)}. Change`}
      triggerClassName="settlehex-ui-button-subtle flex min-h-[2.75rem] w-fit items-center gap-ui-2 rounded-pill py-ui-1 pl-ui-1 pr-ui-3 type-action-small"
      triggerContent={
        <>
          <span aria-hidden="true" className={`h-ui-8 w-ui-8 rounded-pill ring-2 ring-surface-selected ${colour.swatch}`} />
          <span aria-hidden="true">{colourName(colour.id)}</span>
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

function Tag({ children, tone = "neutral" }) {
  const toneClass = tone === "positive" ? "bg-surface-positive text-ink-positive" : "bg-surface-inset text-ink-secondary";
  return <span className={`inline-flex items-center gap-ui-1 rounded-pill px-ui-2.5 py-ui-0.5 type-caption ${toneClass}`}>{children}</span>;
}

function SeatCard({ seat, seats, canPickColour, pending, onPickColour }) {
  const colour = getPlayerColorOption(seat.color);
  return (
    <div className={styles.seat}>
      <span aria-hidden="true" className={styles.avatar}>
        <span className={`${styles.avatarFace} settlehex-ui-avatar-profile rounded-pill bg-gradient-to-t ${colour.gradient}`}>
          <span>{seat.emoji || seat.name?.slice(0, 1) || "?"}</span>
        </span>
        <img className={styles.avatarPiece} src={getPieceSvgPath("settlement", seat.color)} alt="" />
      </span>
      <div className="grid min-w-0 flex-1 content-center gap-ui-2">
        <div className="[overflow-wrap:anywhere] type-title text-ink-primary">{seat.name}</div>
        <div className="flex flex-wrap items-center gap-ui-1">
          {seat.isHost ? <Tag>Host</Tag> : null}
          {seat.isYou ? <Tag>You</Tag> : null}
          {seat.away ? <Tag>Away</Tag> : null}
          {!seat.isHost ? (
            seat.ready
              ? <Tag tone="positive"><CheckIcon aria-hidden="true" className="h-4 w-4" />Ready</Tag>
              : <Tag>Not ready</Tag>
          ) : null}
        </div>
        {seat.isYou && canPickColour ? (
          <ColourPicker seat={seat} seats={seats} disabled={pending} onPick={onPickColour} />
        ) : null}
      </div>
    </div>
  );
}

// An empty seat: seated players get the invite link, a visitor takes it.
function OpenSeat({ lobby, mode, playerName }) {
  return (
    <div className={`${styles.seat} ${styles.seatOpen}`}>
      <span aria-hidden="true" className={styles.avatar}>
        <span className={styles.avatarOpen}><PlusIcon className="h-1/2 w-1/2" /></span>
      </span>
      <div className="grid min-w-0 flex-1 content-center gap-ui-2">
        <div className="type-title text-ink-secondary">Open seat</div>
        {mode === "invite" && lobby.id ? (
          <>
            <CopyInviteButton path={`/lobby/${lobby.id}`} />
            <p className="type-caption text-ink-secondary">
              {lobby.visibility === "public" ? "Listed on Lobbies too" : "Only people with the link can join"}
            </p>
          </>
        ) : null}
        {mode === "join" ? (
          <p className="type-body-small text-ink-secondary">
            {playerName ? `Joining as ${playerName}` : "You’ll join with a generated guest profile."}
          </p>
        ) : null}
      </div>
    </div>
  );
}

// The players face each other across the table. Seat count stays general:
// two seats get the VS badge, more seats sit in a grid.
export function LobbyFaceOff({ lobby, view, pending, onPickColour, playerName }) {
  const canPickColour = view === "host" || view === "guest";
  const isSeated = canPickColour;
  const slots = Array.from({ length: lobby.seatCount }, (_, index) => lobby.seats[index] ?? null);
  // Show the visitor which open seat they will take.
  const firstOpen = slots.indexOf(null);
  const seatFor = (seat, index) => (seat ? (
    <SeatCard key={`seat-${index}`} seat={seat} seats={lobby.seats} canPickColour={canPickColour}
      pending={pending} onPickColour={onPickColour} />
  ) : (
    <OpenSeat key={`open-${index}`} lobby={lobby}
      mode={isSeated ? "invite" : view === "visitor" && index === firstOpen ? "join" : "none"} playerName={playerName} />
  ));
  return (
    <section aria-labelledby="lobby-seats-heading" className={styles.stage} data-seats={lobby.seatCount}>
      <h2 id="lobby-seats-heading" className="sr-only">Players {lobby.seats.length} of {lobby.seatCount}</h2>
      {lobby.seatCount === 2 ? (
        <>
          {seatFor(slots[0], 0)}
          <span aria-hidden="true" className={styles.versus}><span className="type-action">VS</span></span>
          {seatFor(slots[1], 1)}
        </>
      ) : slots.map(seatFor)}
    </section>
  );
}
