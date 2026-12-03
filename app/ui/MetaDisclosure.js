"use client";

import { Popover } from "./Popover";
import { cn } from "./cn";

export function MetaDisclosure({
  label,
  ariaLabel,
  children,
  open,
  onOpenChange,
  className = "",
  triggerClassName = "",
  panelClassName = "",
  align = "end",
  sideOffset = 8,
}) {
  return (
    <div className={cn("inline-flex text-left", className)}>
      <Popover
        open={open}
        onOpenChange={onOpenChange}
        align={align}
        sideOffset={sideOffset}
        triggerAriaLabel={ariaLabel}
        triggerClassName={cn(
          "settlehex-ui-focus settlehex-ui-link min-h-[2.75rem] min-w-[2.75rem] text-center rounded-[var(--settlehex-ui-radius-small)] px-ui-1 type-caption text-ink-secondary hover:text-ink-primary",
          triggerClassName
        )}
        triggerContent={<span>{label}</span>}
        className={cn(
          "w-[min(19rem,calc(100vw-1.5rem))] p-ui-4 text-ink-primary",
          panelClassName
        )}
      >
        {children}
      </Popover>
    </div>
  );
}
