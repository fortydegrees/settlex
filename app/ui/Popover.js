"use client";

import React from "react";
import { Popover as BasePopover } from "@base-ui/react/popover";
import { cn } from "./cn";

export function Popover({
  open,
  onOpenChange,
  triggerContent,
  triggerClassName = "",
  triggerAriaLabel,
  children,
  className = "",
  variant = "default",
  sideOffset = 10,
  align = "center",
}) {
  // A hint can be previewed on hover and pinned with a click, tap or key.
  const hint = variant === "hint";
  return (
    <BasePopover.Root open={open} onOpenChange={onOpenChange}>
      <BasePopover.Trigger
        openOnHover={hint}
        delay={hint ? 250 : undefined}
        aria-label={triggerAriaLabel}
        className={cn(
          "settlehex-ui-focus",
          triggerClassName
        )}
      >
        {triggerContent}
      </BasePopover.Trigger>
      <BasePopover.Portal>
        <BasePopover.Positioner
          sideOffset={sideOffset}
          align={align}
          className="settlehex-ui-layer-popover"
        >
          <BasePopover.Popup
            initialFocus={hint ? (source) => source === "keyboard" : undefined}
            className={cn(
              "settlehex-ui-pane settlehex-ui-overlay-motion w-max",
              hint
                ? "settlehex-ui-tooltip max-w-[min(16rem,calc(100vw-2rem))] px-ui-3 py-ui-2 text-center text-balance type-caption text-ink-secondary"
                : "settlehex-ui-popover p-ui-3",
              className
            )}
          >
            {hint ? <BasePopover.Title>{children}</BasePopover.Title> : children}
          </BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
  );
}
