"use client";

import { useRef, useState } from "react";
import { CheckIcon, GlobeAltIcon, LockClosedIcon, PlayIcon } from "@heroicons/react/20/solid";
import { AlertDialog } from "../../../ui/AlertDialog";
import { Banner } from "../../../ui/Banner";
import { Button } from "../../../ui/Button";
import { PageBack, PageFrame } from "../../../ui/PageFrame";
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
  stageRef,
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
  arrivalPreview = false,
  joining = false,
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
  const provisional = Boolean(creation || arrivalPreview);
  const busy = provisional || Object.values(pending).some(Boolean);
  const seatControlsBusy = busy && !pending.seat;
  const starting = Boolean(lobby?.starting);
  const expectingSeat = view === "visitor" && joining && lobby.seats.length < lobby.seatCount && !starting;
  const isSeated = view === "host" || view === "guest";
  const departing = pending.leave;
  const blocked = Boolean(pending.join || pending.start || pending.remove || departing || starting);
  const settingsBlocked = Boolean(provisional || pending.seat) || blocked;
  const { title, hint } = describeLobbyHeadline(lobby);
  const hostName = lobby?.status === "open" && lobby.seats.find((seat) => seat.isHost)?.name;
  const errorBanner = <Banner show={Boolean(error)} variant="danger" title={<span role="alert">{error}</span>} />;

  const mainAction = (() => {
    switch (expectingSeat ? "guest" : view) {
      case "host":
        return (
          <Button heavy size="xl" className="w-full sm:w-auto" variant={lobby.canStart ? "primary" : "secondary"}
            pending={Boolean(pending.start && lobby.canStart) || starting}
            pendingLabel="Starting…"
            disabled={busy || starting} onClick={async () => {
              if (await onStart?.() === "waiting") chatRef.current?.scrollIntoView({ block: "nearest" });
            }}>
            <PlayIcon aria-hidden="true" className="h-6 w-6" />Start game
          </Button>
        );
      case "guest":
        return (
          <Button heavy variant={you?.ready ? "secondary" : "primary"} size="xl" className="w-full sm:w-auto"
            pending={starting} pendingLabel="Starting…" disabled={expectingSeat || seatControlsBusy || starting}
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
      <div className={`-mt-ui-4 ${styles.roomContent}`}>
        {!isClosed && (
          <div className="flex items-start gap-ui-4">
            <PageBack label={isSeated ? "Leave lobby" : "Back to lobbies"}
              disabled={blocked || provisional || joining} onClick={isSeated ? onLeave : onBack} />
            {creation?.pending && (
              <span role="status" className={creation.showProgress
                ? "settlehex-ui-sky-ink inline-flex min-h-[2.75rem] items-center gap-ui-2 type-label" : "sr-only"}>
                <span aria-hidden="true" className="settlehex-ui-spinner" />Opening lobby…
              </span>
            )}
          </div>
        )}
        <div className={styles.roomLayout} aria-busy={creation?.pending || undefined}>
          <Panel bodyClassName="grid gap-ui-5 p-ui-4 sm:p-ui-6">
            <header className="grid gap-x-ui-4 gap-y-ui-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
              <h1 className="flex min-w-0 whitespace-nowrap type-page text-ink-primary" title={title} aria-label={title}>
                {hostName ? <><span className="truncate">{hostName}</span><span>’s lobby</span></> : title}
              </h1>
              <div className="flex flex-wrap items-center gap-ui-2">
                {view === "host" ? (
                  <SegmentedControl label="Who can join" options={VISIBILITY_OPTIONS} value={lobby.visibility}
                    disabled={settingsBlocked} onValueChange={(visibility) => onConfigure?.({ visibility })} />
                ) : !isClosed && lobby ? <VisibilityTag visibility={lobby.visibility} /> : null}
                {view === "visitor" && lobby.seats.length >= lobby.seatCount && <span className="type-label text-ink-secondary">Spectating</span>}
              </div>
            </header>
            <p role="status" className="sr-only">
              {[title, hint].filter(Boolean).join(". ")}
            </p>

            <Banner show={Boolean(notice)} variant="neutral" title={notice} />
            {view === "visitor" && errorBanner}

            {!isClosed && lobby ? (
              <>
                <LobbyFaceOff lobby={lobby} stageRef={stageRef} view={view} onJoin={onJoin} onRemove={onRemove && kick} joining={expectingSeat}
                  pending={busy || starting} kickDisabled={settingsBlocked} colourDisabled={seatControlsBusy || starting}
                  onPickColour={(color) => onUpdateSeat?.({ color })} />
                <LobbyRuleTiles lobby={lobby} canEdit={view === "host" && !starting} pending={settingsBlocked} onConfigure={onConfigure} />
              </>
            ) : null}

            {view !== "visitor" && errorBanner}

            {mainAction ? (
              <footer className="flex flex-col gap-ui-2 border-t border-edge-subtle pt-ui-4 sm:items-end">
                {isClosed && hint && <p className="type-body-small text-ink-secondary">{hint}</p>}
                {mainAction}
              </footer>
            ) : null}
          </Panel>
          {!isClosed && (
            <aside ref={chatRef} className={styles.chat} aria-label="Lobby chat" aria-live="polite" aria-relevant="additions">
              <LobbyChat key={lobby.id} lobby={lobby} account={chatAccount} onSend={onSendMessage} composerDisabled={provisional || expectingSeat} onKick={kick} />
            </aside>
          )}
        </div>
      </div>
      <AlertDialog open={Boolean(finalKick)} onOpenChange={(open) => { if (!open) setFinalKick(null); }}
        title={`Remove ${finalKick?.name ?? "player"}?`}
        confirmLabel="Remove" onConfirm={() => onRemove?.(finalKick.key)} />
    </PageFrame>
  );
}
