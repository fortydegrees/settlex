"use client";

import React from "react";
import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { XMarkIcon } from "@heroicons/react/20/solid";
import { IconButton } from "./IconButton";
import { cn } from "./cn";

export function Dialog({
  open,
  keepMounted = false,
  onOpenChange,
  onOpenChangeComplete,
  initialFocus,
  finalFocus,
  title,
  titleClassName = "type-title text-ink-primary",
  dismissible = true,
  showClose = false,
  description = null,
  actions = null,
  children = null,
  className = "",
  bodyClassName = "",
  maxWidthClassName = "max-w-md",
}) {
  const hasClose = dismissible && showClose;
  const prompt = actions && !children;
  return (
    <BaseDialog.Root
      open={open}
      onOpenChangeComplete={onOpenChangeComplete}
      disablePointerDismissal={!dismissible}
      onOpenChange={(nextOpen, details) => {
        if (!nextOpen && !dismissible) {
          details.cancel();
          return;
        }
        onOpenChange?.(nextOpen, details);
      }}
    >
      <BaseDialog.Portal keepMounted={keepMounted}>
        <BaseDialog.Backdrop className="settlehex-ui-dialog-backdrop settlehex-ui-layer-dialog fixed inset-0 backdrop-blur-sm" />
        <BaseDialog.Viewport className="settlehex-ui-dialog-viewport settlehex-ui-layer-dialog fixed inset-0 flex items-center justify-center">
          <BaseDialog.Popup
            initialFocus={initialFocus}
            finalFocus={finalFocus}
            inert={!open}
            className={cn(
              "settlehex-ui-pane settlehex-ui-dialog-popup settlehex-ui-dialog-surface w-full",
              maxWidthClassName,
              className
            )}
          >
            <BaseDialog.Title className={cn(titleClassName, hasClose && "px-ui-8 text-center", prompt && "break-words text-balance text-center")}>
              {title}
            </BaseDialog.Title>

            {description ? (
              <BaseDialog.Description className={cn("mt-ui-2 type-body-small text-ink-secondary", (prompt || hasClose) && "text-balance text-center")}>
                {description}
              </BaseDialog.Description>
            ) : null}

            {children ? (
              <div className={cn("mt-ui-5", bodyClassName)}>{children}</div>
            ) : null}

            {actions ? (
              <div className={cn("mt-ui-6 flex flex-wrap gap-ui-2", prompt ? "settlehex-ui-prompt-actions" : "justify-end")}>
                {actions}
              </div>
            ) : null}
            {hasClose && (
              <BaseDialog.Close render={<IconButton aria-label="Close" variant="ghost" className="!absolute right-ui-3 top-ui-3" />}>
                <XMarkIcon aria-hidden="true" />
              </BaseDialog.Close>
            )}
          </BaseDialog.Popup>
        </BaseDialog.Viewport>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  );
}
