import React from "react";
import { cn } from "./cn";

// Stack both labels in one grid cell so changing status never moves the
// surrounding controls. Buttons announce their own busy state.
export function PendingLabel({ children, pending, pendingLabel, announce = false }) {
  return (
    <span className="settlehex-ui-pending-label">
      <span className="inline-flex min-w-0 items-center gap-ui-2 [justify-content:inherit]" aria-hidden={pending ? true : undefined}>
        {children}
      </span>
      <span role={announce ? "status" : undefined} aria-hidden={!pending || undefined}
        className={cn("inline-flex min-w-0 items-center gap-ui-2", announce ? "type-label text-ink-secondary" : "justify-center")}>
        <span aria-hidden="true" className="settlehex-ui-spinner" />
        {pendingLabel}
      </span>
    </span>
  );
}
