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

export function LobbyRoom({
  lobby,
  pending = {},
  error = "",
  notice = "",
  onJoin,
  onSendMessage,
  chatAccount = null,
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
  const seatControlsBusy = busy && !pending.seat;
  const starting = Boolean(lobby?.starting);
  const isSeated = view === "host" || view === "guest";
  const departing = pending.leave;
  const blocked = Boolean(pending.join || pending.start || pending.remove || departing || starting);
  const settingsBlocked = Boolean(creation?.error || pending.seat) || blocked;
  const { title, hint } = describeLobbyHeadline(lobby);

  const mainAction = (() => {
    switch (view) {
      case "host":
        return (
          <Button heavy size="xl" className="w-full sm:w-auto" variant={lobby.canStart ? "primary" : "secondary"}
            pending={Boolean(creation?.showProgress || (pending.start && lobby.canStart)) || starting}
            pendingLabel={creation ? "Opening…" : "Starting…"}
            disabled={busy || starting} onClick={async () => {
              if (await onStart?.() === "waiting") chatRef.current?.scrollIntoView({ block: "nearest" });
            }}>
            <PlayIcon aria-hidden="true" className="h-6 w-6" />Start game
          </Button>
        );
      case "guest":
        return (
          <Button heavy variant={you?.ready ? "secondary" : "primary"} size="xl" className="w-full sm:w-auto"
            pending={starting} pendingLabel="Starting…" disabled={seatControlsBusy || starting}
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
      {creation?.pending && <p role="status" className="sr-only">Opening your lobby…</p>}
      <div className={styles.roomLayout} inert={creation?.pending || undefined}>
        <Panel bodyClassName="grid gap-ui-5 p-ui-4 sm:p-ui-6">
          <header className="flex flex-wrap items-center justify-between gap-x-ui-4 gap-y-ui-3">
            <h1 className="min-w-0 break-words type-page text-ink-primary">{title}</h1>
            <div className="flex flex-wrap items-center gap-ui-2">
              {view === "host" ? (
                <SegmentedControl label="Who can join" options={VISIBILITY_OPTIONS} value={lobby.visibility}
                  disabled={settingsBlocked} onValueChange={(visibility) => onConfigure?.({ visibility })} />
              ) : !isClosed && lobby ? <VisibilityTag visibility={lobby.visibility} /> : null}
              {view === "visitor" && lobby.seats.length >= lobby.seatCount && <span className="type-label text-ink-secondary">Spectating</span>}
              {!isClosed && !creation?.error ? (
                <Button type="button" variant="secondary" size="sm" pending={Boolean(pending.leave)} pendingLabel="Leaving…"
                  disabled={blocked && !pending.leave} onClick={isSeated ? onLeave : onBack}>
                  <ArrowLeftStartOnRectangleIcon aria-hidden="true" className="h-5 w-5" />Leave
                </Button>
              ) : null}
            </div>
          </header>
          <p role="status" className="sr-only">
            {[title, hint].filter(Boolean).join(". ")}
          </p>

          <Banner show={Boolean(notice)} variant="neutral" title={notice} />

          {!isClosed && lobby ? (
            <>
              <LobbyFaceOff lobby={lobby} view={view} onJoin={onJoin} onRemove={kick} joining={pending.join || pending.arrive}
                pending={busy || starting || Boolean(creation?.error)} colourDisabled={seatControlsBusy || starting || Boolean(creation?.error)}
                onPickColour={(color) => onUpdateSeat?.({ color })} />
              <LobbyRuleTiles lobby={lobby} canEdit={view === "host" && !starting} pending={settingsBlocked} onConfigure={onConfigure} />
            </>
          ) : null}

          <Banner show={Boolean(error)} variant="danger" title="Lobby error" body={error} />

          {creation?.error ? (
            <footer className="flex flex-wrap gap-ui-3 border-t border-edge-subtle pt-ui-5">
              <Button variant="ghost" onClick={onBack}>Back</Button>
              <Button onClick={onRetryCreation}>Try again</Button>
            </footer>
          ) : mainAction ? (
            <footer className="flex flex-col gap-ui-2 border-t border-edge-subtle pt-ui-4 sm:items-end">
              {isClosed && hint && <p className="type-body-small text-ink-secondary">{hint}</p>}
              {mainAction}
            </footer>
          ) : null}
        </Panel>
        {!isClosed && !creation?.error && (
          <aside ref={chatRef} className={styles.chat} aria-label="Lobby chat" aria-live="polite" aria-relevant="additions">
            <LobbyChat key={lobby.id} lobby={lobby} account={chatAccount} opening={Boolean(creation?.pending)} onSend={onSendMessage} onKick={kick} />
          </aside>
        )}
      </div>
      <AlertDialog open={Boolean(finalKick)} onOpenChange={(open) => { if (!open) setFinalKick(null); }}
        title={`Kick ${finalKick?.name ?? "player"} again?`} description="A second kick blocks them from this lobby."
        confirmLabel="Kick player" cancelLabel="Cancel" onConfirm={() => onRemove?.(finalKick.key)} />
    </PageFrame>
  );
}
