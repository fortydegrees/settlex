"use client";

import React from "react";
import { AlertDialog as BaseAlertDialog } from "@base-ui/react/alert-dialog";
import { Button } from "./Button";
import { cn } from "./cn";

export function AlertDialog({
  open,
  onOpenChange,
  title,
  description = null,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  onConfirm,
  onCancel,
  className = "",
  confirmVariant = "danger",
}) {
  const cancelRef = React.useRef(null);
  // Callers clear their selection on close. Keep the wording through the
  // exit transition without retaining the action or the selected record.
  const lastCopy = React.useRef(null);
  const copy = { title, description, confirmLabel, cancelLabel };
  if (open) lastCopy.current = copy;
  const display = lastCopy.current ?? copy;
  const handleCancel = () => {
    onCancel?.();
    onOpenChange?.(false);
  };

  const handleConfirm = () => {
    onConfirm?.();
    onOpenChange?.(false);
  };

  return (
    <BaseAlertDialog.Root open={open} onOpenChange={onOpenChange}>
      <BaseAlertDialog.Portal>
        <BaseAlertDialog.Backdrop className="settlehex-ui-dialog-backdrop settlehex-ui-layer-dialog fixed inset-0 backdrop-blur-sm" />
        <BaseAlertDialog.Viewport className="settlehex-ui-dialog-viewport settlehex-ui-layer-dialog fixed inset-0 flex items-center justify-center">
          <BaseAlertDialog.Popup
            initialFocus={cancelRef}
            inert={!open}
            className={cn(
              "settlehex-ui-pane settlehex-ui-dialog-popup settlehex-ui-dialog-surface w-full max-w-sm text-center",
              className
            )}
          >
            <BaseAlertDialog.Title className="break-words text-balance type-title text-ink-primary">
              {display.title}
            </BaseAlertDialog.Title>

            {display.description ? (
              <BaseAlertDialog.Description className="mt-ui-2 text-balance type-body-small text-ink-secondary">
                {display.description}
              </BaseAlertDialog.Description>
            ) : null}

            <div className="settlehex-ui-prompt-actions mt-ui-6 flex flex-wrap gap-ui-2">
              <Button ref={cancelRef} variant="secondary" onClick={handleCancel}>
                {display.cancelLabel}
              </Button>
              <Button variant={confirmVariant} onClick={handleConfirm}>
                {display.confirmLabel}
              </Button>
            </div>
          </BaseAlertDialog.Popup>
        </BaseAlertDialog.Viewport>
      </BaseAlertDialog.Portal>
    </BaseAlertDialog.Root>
  );
}
