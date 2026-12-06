import React from "react";
import { Button } from "../../../ui/Button";
import { Dialog } from "../../../ui/Dialog";

const formatTimer = (ms) => {
  if (ms == null) return "0:00";
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = String(totalSeconds % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
};

export function IdlePromptModal({
  open = true,
  remainingMs,
  onAcknowledge,
  isSubmitting = false,
  error = null
}) {
  return (
    <Dialog
      open={open}
      dismissible={false}
      title="Are you still there?"
      actions={
        <Button pending={isSubmitting} pendingLabel="Sending…"
          variant="primary"
          type="button"
          data-allow-interaction="true"
          onClick={onAcknowledge}
          disabled={isSubmitting}
        >
          I’m still here
        </Button>
      }
    >
      <div className="type-action-small text-ink-danger">
        Idle Warning
      </div>
      <p className="mt-ui-3 type-body-small text-ink-secondary">
        You’ll forfeit in{" "}
        <span className="tabular-nums type-action-small text-ink-danger">
          {formatTimer(remainingMs)}
        </span>{" "}
        unless you respond.
      </p>
      {error ? (
        <p className="mt-ui-3 type-label text-ink-danger">{error}</p>
      ) : null}
    </Dialog>
  );
}
