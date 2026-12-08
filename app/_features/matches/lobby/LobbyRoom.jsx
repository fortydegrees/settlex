"use client";

import { useRef, useState } from "react";
import { ArrowLeftStartOnRectangleIcon, CheckIcon, GlobeAltIcon, LockClosedIcon, PlayIcon } from "@heroicons/react/20/solid";
import { AlertDialog } from "../../../ui/AlertDialog";
import { Banner } from "../../../ui/Banner";
import { Button } from "../../../ui/Button";
import { PageFrame } from "../../../ui/PageFrame";
import { Panel } from "../../../ui/Panel";
import { SegmentedControl } from "../../../ui/SegmentedControl";
import { LobbyChat } from "./LobbyChat";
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
  pending = {},
  error = "",
  notice = "",
  onJoin,
  onSendMessage,
  onStart,
  onConfigure,
  onUpdateSeat,
  onRemove,
  onLeave,
  onBack,
  onBrowse,
  accountControl = null,
  creation = null,
  onRetryCreation,
}) {
  const chatRef = useRef(null);
  const [finalKick, setFinalKick] = useState(null);
  const kick = (key, name, previouslyKicked) => {
    if (previouslyKicked) setFinalKick({ key, name });
    else onRemove?.(key);
  };
  const view = resolveLobbyView(lobby);
  const isClosed = view === "closed";
  const you = lobby?.seats?.find((seat) => seat.isYou) ?? null;
  const busy = Object.values(pending).some(Boolean);
  const starting = Boolean(lobby?.starting);
  const isSeated = view === "host" || view === "guest";
  const departing = pending.leave;
  const blocked = Boolean(pending.join || pending.start || pending.seat || pending.remove || departing || starting);
  const settingsBlocked = Boolean(creation) || blocked;
  const creationStatus = creation?.pending ? "Opening your lobby…" : "The lobby couldn’t be opened.";
  const { title, hint } = describeLobbyHeadline(lobby);

  const mainAction = (() => {
    switch (view) {
      case "host":
        return (
          <HeavyButton variant={lobby.canStart ? "primary" : "secondary"} pending={Boolean(pending.start && lobby.canStart) || starting} pendingLabel="Starting…"
            disabled={busy || starting} onClick={async () => {
              if (await onStart?.() === "waiting") chatRef.current?.scrollIntoView({ block: "nearest" });
            }}>
            <PlayIcon aria-hidden="true" className="h-6 w-6" />Start game
          </HeavyButton>
        );
      case "guest":
        return (
          <Button variant={you?.ready ? "secondary" : "primary"} size="xl"
            className={`w-full sm:w-auto ${you?.ready ? "" : `settlehex-ui-heavy ${styles.heavy}`}`}
            pending={starting} pendingLabel="Starting…" disabled={Boolean(departing || pending.seat)}
            onClick={() => onUpdateSeat?.({ ready: !you?.ready, settingsKey: lobby.settingsKey })}>
            {you?.ready ? "Not ready" : <><CheckIcon aria-hidden="true" className="h-6 w-6" />I&apos;m ready</>}
          </Button>
        );
      case "visitor":
        return null;
      default:
        return <Button type="button" size="lg" onClick={onBrowse}>Find a lobby</Button>;
    }
  })();

  return (
    // A lobby belongs to the Lobbies section, private ones included, so the
    // site header points back there and to Play.
    <PageFrame currentPath="/lobbies" width="wide" className={styles.roomPage} account={accountControl}>
      <div className={styles.roomLayout}>
        <Panel bodyClassName="grid gap-ui-5 p-ui-4 sm:p-ui-6">
          <header className="flex flex-wrap items-center justify-between gap-x-ui-4 gap-y-ui-3">
            <h1 className="min-w-0 break-words type-page text-ink-primary">{title}</h1>
            <div className="flex flex-wrap items-center gap-ui-2">
              {view === "host" ? (
                <SegmentedControl label="Who can join" options={VISIBILITY_OPTIONS} value={lobby.visibility}
                  disabled={settingsBlocked} onValueChange={(visibility) => onConfigure?.({ visibility })} />
              ) : !isClosed && lobby ? <VisibilityTag visibility={lobby.visibility} /> : null}
              {view === "visitor" && lobby.seats.length >= lobby.seatCount && <span className="type-label text-ink-secondary">Spectating</span>}
              {!isClosed && !creation ? (
                <Button type="button" variant="secondary" size="sm" pending={Boolean(pending.leave)} pendingLabel="Leaving…"
                  disabled={blocked && !pending.leave} onClick={isSeated ? () => onLeave?.("/") : onBack}>
                  <ArrowLeftStartOnRectangleIcon aria-hidden="true" className="h-5 w-5" />Leave
                </Button>
              ) : null}
            </div>
          </header>
          <p role="status" className={creation ? "type-body-small text-ink-secondary" : "sr-only"}>
            {creation ? creationStatus : [title, hint].filter(Boolean).join(". ")}
          </p>

          <Banner show={Boolean(notice)} variant="neutral" title={notice} />

          {!isClosed && lobby ? (
            <>
              <LobbyFaceOff lobby={lobby} view={view} onJoin={onJoin} onRemove={kick} joining={pending.join || pending.arrive} pending={busy || starting || Boolean(creation)}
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
          ) : mainAction ? (
            <footer className="flex flex-col gap-ui-2 border-t border-edge-subtle pt-ui-4 sm:items-end">
              {isClosed && hint && <p className="type-body-small text-ink-secondary">{hint}</p>}
              {mainAction}
            </footer>
          ) : null}
        </Panel>
        {!isClosed && !creation && (
          <aside ref={chatRef} className={styles.chat} aria-label="Lobby chat" aria-live="polite" aria-relevant="additions">
            <LobbyChat key={lobby.id} lobby={lobby} onSend={onSendMessage} onKick={kick} />
          </aside>
        )}
      </div>
      <AlertDialog open={Boolean(finalKick)} onOpenChange={(open) => { if (!open) setFinalKick(null); }}
        title={`Kick ${finalKick?.name ?? "player"} again?`} description="A second kick blocks them from this lobby."
        confirmLabel="Kick player" cancelLabel="Cancel" onConfirm={() => onRemove?.(finalKick.key)} />
    </PageFrame>
  );
}
