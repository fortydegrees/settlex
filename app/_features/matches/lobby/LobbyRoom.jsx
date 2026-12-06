"use client";

import { useState } from "react";
import { ArrowLeftStartOnRectangleIcon, CheckIcon, GlobeAltIcon, LockClosedIcon, PlayIcon, XMarkIcon } from "@heroicons/react/20/solid";
import { AlertDialog } from "../../../ui/AlertDialog";
import { Banner } from "../../../ui/Banner";
import { Button } from "../../../ui/Button";
import { PageFrame } from "../../../ui/PageFrame";
import { Panel } from "../../../ui/Panel";
import { SegmentedControl } from "../../../ui/SegmentedControl";
import { LobbyFaceOff } from "./LobbyFaceOff";
import { LobbyRuleTiles } from "./LobbyRuleTiles";
import { describeLobbyHeadline, resolveLobbyView } from "./lobbyPresentation";
import styles from "./LobbyRoom.module.css";

const iconLabel = (Icon, text) => (
  <span className="inline-flex items-center gap-ui-1.5"><Icon aria-hidden="true" className="h-4 w-4 shrink-0" />{text}</span>
);

const VISIBILITY_OPTIONS = [
  { value: "public", label: iconLabel(GlobeAltIcon, "Public") },
  { value: "private", label: iconLabel(LockClosedIcon, "Private") },
];

function VisibilityTag({ visibility }) {
  const Icon = visibility === "public" ? GlobeAltIcon : LockClosedIcon;
  return (
    <span className="inline-flex items-center gap-ui-1.5 type-label text-ink-secondary">
      <Icon aria-hidden="true" className="h-4 w-4" />
      {visibility === "public" ? "Public lobby" : "Private lobby"}
    </span>
  );
}

// The one heavy button: it starts or advances play (Start, I'm ready, Join).
function HeavyButton({ children, ...props }) {
  return (
    <Button variant="primary" size="xl" className={`settlehex-ui-heavy ${styles.heavy} w-full sm:w-auto`} {...props}>
      {children}
    </Button>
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
  const isFull = (lobby?.seats?.length ?? 0) >= (lobby?.seatCount ?? 2);
  const you = lobby?.seats?.find((seat) => seat.isYou) ?? null;
  const guests = (lobby?.seats ?? []).filter((seat) => !seat.isHost);
  const busy = Object.values(pending).some(Boolean);
  const starting = Boolean(lobby?.starting);
  const isSeated = view === "host" || view === "guest";
  const departing = pending.leave || pending.close;
  const blocked = Boolean(pending.join || pending.start || pending.seat || departing || starting);
  const settingsBlocked = Boolean(creation) || blocked;
  const creationStatus = creation?.pending ? "Opening your lobby…" : "The lobby couldn’t be opened.";
  const { title, hint } = describeLobbyHeadline(lobby);

  const requestClose = () => {
    if (guests.length > 0) setConfirmClose(true);
    else onClose?.();
  };

  const mainAction = (() => {
    switch (view) {
      case "host":
        return (
          <HeavyButton pending={Boolean(pending.start) || starting} pendingLabel="Starting…"
            disabled={departing || (!pending.start && !starting && (!lobby.canStart || busy))} onClick={onStart}>
            <PlayIcon aria-hidden="true" className="h-6 w-6" />Start game
          </HeavyButton>
        );
      case "guest":
        if (you?.ready) {
          return (
            <Button type="button" variant="secondary" size="xl" className="w-full sm:w-auto"
              pending={Boolean(pending.seat) || starting} pendingLabel={starting ? "Starting…" : "Saving…"}
              disabled={departing} onClick={() => onUpdateSeat?.({ ready: false, settingsKey: lobby.settingsKey })}>
              Not ready
            </Button>
          );
        }
        return (
          <HeavyButton pending={Boolean(pending.seat) || starting} pendingLabel={starting ? "Starting…" : "Saving…"}
            disabled={departing} onClick={() => onUpdateSeat?.({ ready: true, settingsKey: lobby.settingsKey })}>
            <CheckIcon aria-hidden="true" className="h-6 w-6" />I&apos;m ready
          </HeavyButton>
        );
      case "visitor":
        if (!isFull) {
          return (
            <HeavyButton type="button" pending={Boolean(pending.join)} pendingLabel="Joining…" onClick={onJoin}>
              Join game
            </HeavyButton>
          );
        }
        return <Button type="button" size="lg" onClick={onBrowse}>Find a lobby</Button>;
      default:
        return <Button type="button" size="lg" onClick={onBrowse}>Find a lobby</Button>;
    }
  })();

  return (
    // A lobby belongs to the Lobbies section, private ones included, so the
    // site header points back there and to Play.
    <PageFrame currentPath="/lobbies" account={accountControl}>
      <Panel bodyClassName="grid gap-ui-5 p-ui-4 sm:p-ui-6">
        <header className="flex flex-wrap items-center justify-between gap-x-ui-4 gap-y-ui-3">
          <h1 className="type-page text-ink-primary">{title}</h1>
          <div className="flex flex-wrap items-center gap-ui-2">
            {view === "host" ? (
              <SegmentedControl label="Who can join" options={VISIBILITY_OPTIONS} value={lobby.visibility}
                disabled={settingsBlocked} onValueChange={(visibility) => onConfigure?.({ visibility })} />
            ) : !isClosed && lobby ? <VisibilityTag visibility={lobby.visibility} /> : null}
            {isSeated && !creation ? (
              <Button type="button" variant="ghost" size="sm" pending={Boolean(pending.leave)} pendingLabel="Leaving…"
                disabled={blocked && !pending.leave} onClick={() => onLeave?.("/")}>
                <ArrowLeftStartOnRectangleIcon aria-hidden="true" className="h-5 w-5" />Leave lobby
              </Button>
            ) : null}
            {view === "host" && guests.length > 0 && !creation ? (
              <Button type="button" variant="ghost" size="sm" pending={Boolean(pending.close)} pendingLabel="Closing…"
                disabled={blocked && !pending.close} onClick={requestClose}>
                <XMarkIcon aria-hidden="true" className="h-5 w-5" />Close lobby
              </Button>
            ) : null}
          </div>
        </header>
        {/* The headline and hint change as people join and ready up. */}
        <p role="status" className={creation ? "type-body-small text-ink-secondary" : "sr-only"}>
          {creation ? creationStatus : [title, hint].filter(Boolean).join(". ")}
        </p>

        <Banner show={Boolean(notice)} variant="neutral" title={notice} />

        {!isClosed && lobby ? (
          <>
            <LobbyFaceOff lobby={lobby} view={view} playerName={playerName} pending={busy || starting || Boolean(creation)}
              onPickColour={(color) => onUpdateSeat?.({ color })} />
            <LobbyRuleTiles lobby={lobby} canEdit={view === "host" && !starting} pending={settingsBlocked} onConfigure={onConfigure} />
          </>
        ) : null}

        <Banner show={Boolean(error)} variant="danger" title="Lobby error" body={error} />

        {creation ? (
          creation.error ? (
            <footer className="flex flex-wrap gap-ui-3 border-t border-edge-subtle pt-ui-5">
              <Button variant="ghost" onClick={onBack}>Back</Button>
              <Button onClick={onRetryCreation}>Try again</Button>
            </footer>
          ) : null
        ) : (
          <footer className="flex flex-col gap-ui-3 border-t border-edge-subtle pt-ui-5 sm:flex-row sm:items-center sm:justify-end">
            {hint ? (
              <p aria-hidden="true" className="type-body-small text-ink-secondary sm:text-right">{hint}</p>
            ) : null}
            {mainAction}
            {view === "visitor" ? (
              <Button type="button" variant="ghost" size="md" className="sm:order-first sm:mr-auto" onClick={onBack}>Back to home</Button>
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
