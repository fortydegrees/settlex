"use client";

import React from "react";
import { Tooltip as BaseTooltip } from "@base-ui/react/tooltip";
import { cn } from "./cn";

export function TooltipProvider({ children, delay = 450, closeDelay = 0 }) {
  return (
    <BaseTooltip.Provider delay={delay} closeDelay={closeDelay}>
      {children}
    </BaseTooltip.Provider>
  );
}

export function Tooltip({
  label,
  children,
  className = "",
  side = "top",
  sideOffset = 10,
  align = "center",
  triggerAriaLabel,
  disabled = false,
  openOnTouch = false,
}) {
  const [open, setOpen] = React.useState(false);
  const openedByTouch = React.useRef(false);
  const popupId = React.useId();
  const description = [children.props["aria-describedby"], open && popupId].filter(Boolean).join(" ");
  return (
    <BaseTooltip.Root
      disabled={disabled}
      open={openOnTouch ? open : undefined}
      onOpenChange={(nextOpen, details) => {
        // A tap synthesizes a mouseleave after pointerup. Let tap-away dismiss it.
        if (!nextOpen && openedByTouch.current && details.reason === "trigger-hover") {
          details.cancel();
          return;
        }
        openedByTouch.current = false;
        setOpen(nextOpen);
      }}
    >
      <BaseTooltip.Trigger
        aria-label={triggerAriaLabel}
        aria-describedby={description || undefined}
        render={children}
        closeOnClick={!openOnTouch}
        onPointerEnter={openOnTouch ? (event) => {
          if (event.pointerType === "mouse") openedByTouch.current = false;
        } : undefined}
        onPointerUp={openOnTouch ? (event) => {
          if (!disabled && event.pointerType === "touch") {
            openedByTouch.current = true;
            setOpen(true);
          }
        } : undefined}
      />
      <BaseTooltip.Portal>
        <BaseTooltip.Positioner
          side={side}
          sideOffset={sideOffset}
          align={align}
          className="settlehex-ui-layer-tooltip"
        >
          <BaseTooltip.Popup
            id={popupId}
            role="tooltip"
            className={cn(
              "settlehex-ui-pane settlehex-ui-tooltip settlehex-ui-overlay-motion px-ui-3 py-ui-2 type-caption text-ink-secondary",
              className
            )}
          >
            {label}
          </BaseTooltip.Popup>
        </BaseTooltip.Positioner>
      </BaseTooltip.Portal>
    </BaseTooltip.Root>
  );
}
