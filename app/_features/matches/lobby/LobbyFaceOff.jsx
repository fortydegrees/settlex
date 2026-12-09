"use client";

/* eslint-disable @next/next/no-img-element -- shipped game-piece SVGs are already sized. */
import { useState } from "react";
import { CheckIcon, PlusIcon } from "@heroicons/react/20/solid";
import { PlayerAvatarEmoji } from "../../account/PlayerAvatarEmoji";
import { Button } from "../../../ui/Button";
import { Popover } from "../../../ui/Popover";
import { SwatchPicker } from "../../../ui/SwatchPicker";
import { TooltipProvider } from "../../../ui/Tooltip";
import { getPieceSvgPath } from "../../theme/pieceAssets";
import { PLAYER_COLOR_OPTIONS, getPlayerColorOption } from "../../theme/playerColors";
import { lobbyColorsConflict } from "../../../../lib/shared/lobbyColors";
import { CopyInviteButton } from "./CopyInviteButton";
import styles from "./LobbyRoom.module.css";

const colourName = (id) => (id ? `${id.charAt(0).toUpperCase()}${id.slice(1)}` : "Colour");

function ColourPicker({ seat, seats, disabled, onPick }) {
  const [open, setOpen] = useState(false);
  const colour = getPlayerColorOption(seat.color);
  const opponents = seats.filter((other) => !other.isYou);
  const options = PLAYER_COLOR_OPTIONS.map((option) => {
    const opponent = opponents.find((other) => other.color === option.id)
      ?? opponents.find((other) => lobbyColorsConflict(other.color, option.id));
    const taken = opponent?.color === option.id;
    return {
      ...option,
      disabled: Boolean(opponent),
      disabledReason: opponent ? (
        <>
          {taken ? "Used by " : "Too similar to "}
          <strong className="settlehex-ui-feed-player-name"
            style={{ "--feed-player-color": getPlayerColorOption(opponent.color).nameHex }}>
            {opponent.name}
          </strong>
          {taken ? "" : "’s colour"}
        </>
      ) : null,
    };
  });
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
      <TooltipProvider>
        <SwatchPicker
          options={options}
          value={seat.color}
          disabled={disabled}
          onChange={(color) => {
            setOpen(false);
            if (color !== seat.color) onPick(color);
          }}
        />
      </TooltipProvider>
    </Popover>
  );
}

function Tag({ children, tone = "neutral" }) {
  const toneClass = tone === "positive" ? "bg-surface-positive text-ink-positive" : "bg-surface-inset text-ink-secondary";
  return <span className={`inline-flex items-center gap-ui-1 rounded-pill px-ui-2.5 py-ui-0.5 type-caption ${toneClass}`}>{children}</span>;
}

function SeatCard({ seat, seats, canPickColour, pending, colourDisabled, onPickColour, onRemove }) {
  const colour = getPlayerColorOption(seat.color);
  return (
    <div className={styles.seat}>
      <span aria-hidden="true" className={styles.avatar}>
        <span className={`${styles.avatarFace} settlehex-ui-avatar-profile rounded-pill bg-gradient-to-t ${colour.gradient}`}>
          <span><PlayerAvatarEmoji emoji={seat.emoji || seat.name?.slice(0, 1) || "?"} /></span>
        </span>
        <img className={styles.avatarPiece} src={getPieceSvgPath("settlement", seat.color)} alt="" />
      </span>
      <div className="grid min-w-0 flex-1 content-center gap-ui-2">
        <div title={seat.name} className="truncate type-title text-ink-primary">{seat.name || (seat.isYou ? "You" : "")}</div>
        <div className="flex flex-wrap items-center gap-ui-1">
          {seat.isHost ? <Tag>Host</Tag> : null}
          {seat.awaitingReturn ? <Tag>Not back yet</Tag> : null}
          {seat.away ? <Tag>Away</Tag> : null}
          {!seat.isHost && !seat.awaitingReturn ? (
            seat.ready
              ? <Tag tone="positive"><CheckIcon aria-hidden="true" className="h-4 w-4" />Ready</Tag>
              : <Tag>Not ready</Tag>
          ) : null}
        </div>
        {onRemove && !seat.isHost && (
          <Button type="button" variant="ghost" size="sm" className="w-fit" aria-label={`Kick ${seat.name}`}
            disabled={pending} onClick={() => onRemove(seat.seatKey, seat.name, seat.previouslyKicked)}>Kick</Button>
        )}
        {seat.isYou && canPickColour ? (
          <ColourPicker seat={seat} seats={seats} disabled={colourDisabled} onPick={onPickColour} />
        ) : null}
      </div>
    </div>
  );
}

// An empty seat: seated players get the invite link, a visitor takes it.
function OpenSeat({ lobby, mode, pending, onJoin }) {
  const joinable = mode === "join";
  const Container = joinable ? "button" : "div";
  return (
    <Container className={`${styles.seat} ${styles.seatOpen}`}
      {...(joinable ? { type: "button", disabled: pending, onClick: onJoin, "aria-label": "Take open seat" } : {})}>
      <span aria-hidden="true" className={styles.avatar}>
        <span className={styles.avatarOpen}><PlusIcon className="h-1/2 w-1/2" /></span>
      </span>
      <span className="grid min-w-0 flex-1 content-center gap-ui-2 text-left">
        <span className="type-title text-ink-secondary">Open seat</span>
        {mode === "invite" && <CopyInviteButton path={lobby.id ? `/lobby/${lobby.id}` : null} />}
      </span>
    </Container>
  );
}

// The players face each other across the table. Seat count stays general:
// two seats get the VS badge, more seats sit in a grid.
export function LobbyFaceOff({ lobby, view, pending, colourDisabled = pending, onPickColour, onJoin, onRemove, joining, account }) {
  const canPickColour = view === "host" || view === "guest";
  const isSeated = canPickColour;
  const slots = Array.from({ length: lobby.seatCount }, (_, index) => lobby.seats[index] ?? null);
  // Show the visitor which open seat they will take.
  const firstOpen = slots.indexOf(null);
  const seatFor = (seat, index) => {
    if (joining && view === "visitor" && index === firstOpen) {
      return <div key={`arriving-${index}`} className={styles.seat} aria-label="Your seat">
        <span aria-hidden="true" className={styles.avatar}>
          <span className={styles.avatarOpen}><PlayerAvatarEmoji emoji={account?.avatarEmoji ?? "🙂"} /></span>
        </span>
        <span className="truncate type-title text-ink-primary">{account?.currentUsername || "You"}</span>
      </div>;
    }
    return seat ? (
      <SeatCard key={`seat-${index}`} seat={seat} seats={lobby.seats} canPickColour={canPickColour}
        pending={pending} colourDisabled={colourDisabled} onPickColour={onPickColour} onRemove={view === "host" ? onRemove : undefined} />
    ) : (
      <OpenSeat key={`open-${index}`} lobby={lobby}
        mode={isSeated ? "invite" : view === "visitor" && index === firstOpen ? "join" : "none"} onJoin={onJoin} pending={pending} />
    );
  };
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
