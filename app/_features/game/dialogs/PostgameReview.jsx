"use client";

import { createContext, lazy, useCallback, useContext, useEffect, useImperativeHandle, useState } from "react";
import { createPortal } from "react-dom";
import { LazyDialog } from "../../../ui/LazyDialog";
import { Button } from "../../../ui/Button";
import { Dialog } from "../../../ui/Dialog";
import { InlineNotice } from "../../../ui/InlineNotice";

const ReviewContext = createContext({});
const loadPostgameDialogs = () => import("./postgameDialogs");
const Results = lazy(() => loadPostgameDialogs().then(module => ({ default: module.GameOverModal })));
const Stats = lazy(() => loadPostgameDialogs().then(module => ({ default: module.ReplayMatchStats })));

export { loadPostgameDialogs };

export function ResultDialog({ open, finalFocus, onOpenChangeComplete, ...props }) {
  const { statsOpen, setResultVisible } = useContext(ReviewContext);
  return <LazyDialog {...props} component={Results}
    onOpenChangeComplete={(visible) => {
      setResultVisible?.(visible);
      onOpenChangeComplete?.(visible);
    }}
    open={open && !statsOpen} finalFocus={statsOpen ? false : finalFocus} />;
}

// A rapid dismissal can end either popup's lifetime first. Keep the dimming
// layer independent of both portals, alongside the other game overlays.
function ReviewBackdrop() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted && createPortal(
    <div className="match-review-backdrop settlehex-ui-dialog-backdrop fixed inset-0 pointer-events-none" aria-hidden="true" />,
    document.body
  );
}

// Only a player with alerts paused for this match has another decision to make.
function ResumeAlerts({ navigation, open }) {
  const busy = Boolean(navigation.pending);
  return (
    <Dialog open={open} onOpenChange={next => { if (!next) navigation.cancel(); }}
      title="Turn match alerts back on?" dismissible={!busy} showClose maxWidthClassName="max-w-md">
      <InlineNotice className="pb-ui-3 type-body-small text-ink-danger">{navigation.alertError}</InlineNotice>
      <div className="grid gap-ui-2">
        <Button onClick={navigation.continueWithAlerts} disabled={busy}
          pending={busy && navigation.resuming === true} pendingLabel="Continuing…">
          {navigation.alertError ? "Retry" : "Turn on alerts"}
        </Button>
        <Button variant="secondary" onClick={navigation.continueWithoutAlerts} disabled={busy}
          pending={busy && navigation.resuming === false} pendingLabel="Continuing…">
          Continue without alerts
        </Button>
      </div>
    </Dialog>
  );
}

// Keep the board, log and replay controls as stable children. Only the two
// dialog owners need to render when the player switches between them.
export function PostgameReview({ children, controls, identity, enabled, navigation, onWatchMoment, ...props }) {
  const [request, setRequest] = useState(null);
  const [resultVisible, setResultVisible] = useState(false);
  const open = enabled && request?.identity === identity;
  const watchMoment = useCallback((eventIndex) => {
    setRequest(null);
    onWatchMoment(eventIndex);
  }, [onWatchMoment]);

  useImperativeHandle(controls, () => ({
    open: (themeId) => setRequest({ identity, themeId }),
    isOpen: open,
  }), [identity, open]);

  return (
    <ReviewContext.Provider value={{ statsOpen: open, setResultVisible }}>
      {children}
      {props.preload && <ReviewBackdrop />}
      <LazyDialog {...props} component={Stats} identity={identity} prepare={resultVisible}
        open={open && !navigation.confirm} themeId={request?.themeId}
        onWatchMoment={watchMoment} onClose={() => setRequest(null)} />
      <LazyDialog component={ResumeAlerts} open={Boolean(navigation.confirm)} navigation={navigation} />
    </ReviewContext.Provider>
  );
}
