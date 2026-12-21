import React from "react";
import { Button } from "../../../ui/Button";
import { InlineNotice } from "../../../ui/InlineNotice";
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
      title="Still there?"
      maxWidthClassName="max-w-sm"
      className="text-center"
      bodyClassName="mt-ui-2"
      actions={
        <Button className="w-full" pending={isSubmitting} pendingLabel="Sending…"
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
      <p className="type-body text-ink-secondary">
        You’ll forfeit in{" "}
        <span className="tabular-nums type-action text-ink-danger">{formatTimer(remainingMs)}</span>
      </p>
      <InlineNotice className="pt-ui-2 type-body-small text-ink-danger">{error}</InlineNotice>
    </Dialog>
  );
}
