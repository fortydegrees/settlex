"use client";

/* eslint-disable @next/next/no-img-element -- shipped game-piece SVGs are already sized. */
import { useEffect, useState } from "react";
import { CheckIcon, EllipsisHorizontalIcon, PlusIcon, UserCircleIcon, UserMinusIcon } from "@heroicons/react/20/solid";
import { PlayerAvatarEmoji } from "../../account/PlayerAvatarEmoji";
import { profileHref } from "../../profile/profileFormat";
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

const playerActionClassName = "settlehex-ui-focus settlehex-ui-motion-feedback flex min-h-[2.75rem] items-center gap-ui-2.5 rounded-small px-ui-3 text-left type-action-small hover:bg-surface-inset";

function SeatActions({ seat, onKick, pending }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="absolute right-ui-1 top-ui-1">
      <Popover open={open} onOpenChange={setOpen} align="end" sideOffset={4}
        triggerAriaLabel={`Player options for ${seat.name}`}
        triggerClassName="settlehex-ui-button-ghost grid h-11 w-11 place-items-center rounded-pill text-ink-secondary"
        triggerContent={<EllipsisHorizontalIcon className="h-5 w-5" aria-hidden="true" />}
        className="!p-ui-1">
        <div className="grid">
          <a href={profileHref(seat.name)} target="_blank" rel="noopener noreferrer"
            className={`${playerActionClassName} text-ink-primary`} onClick={() => setOpen(false)}>
            <UserCircleIcon className="h-5 w-5 text-ink-secondary" aria-hidden="true" />
            View profile<span className="sr-only"> (opens in a new tab)</span>
          </a>
          {onKick && (
            <button type="button" disabled={pending} className={`${playerActionClassName} text-ink-danger disabled:opacity-50`}
              onClick={() => {
                setOpen(false);
                onKick(seat.seatKey, seat.name, seat.previouslyKicked);
              }}>
              <UserMinusIcon className="h-5 w-5" aria-hidden="true" />
              Remove from lobby
            </button>
          )}
        </div>
      </Popover>
    </div>
  );
}

function SeatCard({ seat, seats, canPickColour, pending, colourDisabled, onPickColour, onRemove }) {
  const colour = getPlayerColorOption(seat.color);
  const onKick = !seat.isYou && !seat.isHost && seat.seatKey ? onRemove : undefined;
  return (
    <div className={`relative ${styles.seat}`}>
      <span aria-hidden="true" className={styles.avatar}>
        <span className={`${styles.avatarFace} settlehex-ui-avatar-profile rounded-pill ${seat.color ? `bg-gradient-to-t ${colour.gradient}` : "settlehex-ui-skeleton"}`}>
          <span><PlayerAvatarEmoji emoji={seat.emoji || seat.name?.slice(0, 1)} /></span>
        </span>
        {seat.color && <img className={styles.avatarPiece} data-lobby-settlement={seat.color}
          src={getPieceSvgPath("settlement", seat.color)} alt="" />}
      </span>
      <div className="grid min-w-0 flex-1 content-center gap-ui-2">
        <div title={seat.name} className="truncate pr-ui-8 type-title text-ink-primary">{seat.name || (seat.isYou ? "You" : "")}</div>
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
        {seat.isYou && canPickColour ? (
          seat.color ? <ColourPicker seat={seat} seats={seats} disabled={colourDisabled} onPick={onPickColour} />
            : <span aria-hidden="true" className="settlehex-ui-skeleton h-11 w-20 rounded-pill" />
        ) : null}
      </div>
      {seat.name && <SeatActions seat={seat} onKick={onKick} pending={pending} />}
    </div>
  );
}

// An empty seat: seated players get the invite link, a visitor takes it.
function OpenSeat({ lobby, mode, pending, onJoin }) {
  const joining = mode === "joining";
  const [showProgress, setShowProgress] = useState(false);
  useEffect(() => {
    if (!joining) {
      setShowProgress(false);
      return;
    }
    const timer = setTimeout(() => setShowProgress(true), 500);
    return () => clearTimeout(timer);
  }, [joining]);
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
        {joining && <>
          <span role="status" className="flex items-center gap-ui-1 type-caption text-ink-secondary">
            <span className={`inline-flex items-center gap-ui-1 rounded-pill px-ui-2.5 py-ui-0.5 ${showProgress ? "" : "invisible"}`}>
              <span aria-hidden="true" className="settlehex-ui-spinner" />Joining…
            </span>
          </span>
          <span aria-hidden="true" className="h-11" />
        </>}
        {mode === "invite" && <CopyInviteButton path={lobby.id ? `/lobby/${lobby.id}` : null} />}
      </span>
    </Container>
  );
}

// The players face each other across the table. Seat count stays general:
// two seats get the VS badge, more seats sit in a grid.
export function LobbyFaceOff({ lobby, view, pending, kickDisabled = pending, colourDisabled = pending, onPickColour, onJoin, onRemove, joining, stageRef }) {
  const isSeated = view === "host" || view === "guest";
  const slots = Array.from({ length: lobby.seatCount }, (_, index) => lobby.seats[index] ?? null);
  const firstOpen = slots.indexOf(null);
  const openMode = joining ? "joining" : isSeated ? "invite" : "join";
  const seatFor = (seat, index) => (seat ? (
    <SeatCard key={seat.isYou ? "self" : `seat-${seat.name}`} seat={seat} seats={lobby.seats} canPickColour={isSeated}
      pending={kickDisabled} colourDisabled={colourDisabled} onPickColour={onPickColour} onRemove={view === "host" ? onRemove : undefined} />
  ) : (
    <OpenSeat key={`open-${index}`} lobby={lobby}
      mode={index === firstOpen || isSeated ? openMode : "none"} onJoin={onJoin} pending={pending} />
  ));
  return (
    <section ref={stageRef} aria-labelledby="lobby-seats-heading" className={styles.stage} data-seats={lobby.seatCount}>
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
