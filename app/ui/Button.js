import React from "react";
import { cn } from "./cn";
import { HeavyButton } from "./HeavyButton";

const SIZE_STYLES = {
  sm: "min-h-[2.75rem] px-ui-4 py-ui-2 type-action-small",
  md: "min-h-[2.95rem] px-ui-5 py-ui-3 type-action-small",
  lg: "min-h-[3.2rem] px-ui-6 py-ui-3.5 type-action",
  xl: "min-h-[3.75rem] px-ui-7 py-ui-4 type-action-large",
};

const VARIANT_STYLES = {
  primary: "settlehex-ui-button-primary",
  secondary: "settlehex-ui-button-secondary",
  utility: "settlehex-ui-button-secondary settlehex-ui-button-utility",
  accent: "settlehex-ui-button-accent",
  ghost: "settlehex-ui-button-ghost",
  subtle: "settlehex-ui-button-subtle",
  danger: "settlehex-ui-button-danger",
};

const VARIANT_ALIASES = {
  pill: "utility",
  chip: "subtle",
};

export const Button = React.forwardRef(function Button(
  {
    variant = "primary",
    size = "md",
    heavy = false,
    sheen = false,
    className = "",
    type = "button",
    pending,
    pendingLabel = null,
    pendingFocusable = false,
    disabled,
    onClick,
    children,
    ...props
  },
  ref
) {
  const resolvedVariant = VARIANT_ALIASES[variant] ?? variant;
  // Wait (interaction grammar): a pending button shows the shared spinner and
  // its pending label in place. Both labels share one grid cell and only one
  // is visible, so the button keeps the width of the longer one and nothing
  // around it moves.
  const tracksPending = pending !== undefined;
  // A disabled button drops keyboard focus. Where a button can go pending
  // while focused without being pressed (Load more under auto-load),
  // `pendingFocusable` keeps it focusable and inert instead.
  const inertWhilePending = Boolean(pending && pendingFocusable && !disabled);
  const content = !tracksPending ? children : (
    <span className="settlehex-ui-button-labels" data-pending={pending ? "true" : undefined}>
      <span className="settlehex-ui-button-label inline-flex min-w-0 items-center [justify-content:inherit] gap-ui-2" aria-hidden={pending || undefined}>
        {children}
      </span>
      <span className="settlehex-ui-button-pending inline-flex min-w-0 items-center justify-center gap-ui-2" aria-hidden={!pending || undefined}>
        <span aria-hidden="true" className="settlehex-ui-spinner" />
        {pendingLabel}
      </span>
    </span>
  );

  const Control = heavy ? HeavyButton : "button";
  const face = cn("settlehex-ui-button", SIZE_STYLES[size] ?? SIZE_STYLES.md,
    VARIANT_STYLES[resolvedVariant] ?? VARIANT_STYLES.primary);
  return (
    <Control
      ref={ref}
      type={type}
      disabled={disabled || (pending && !inertWhilePending)}
      aria-disabled={inertWhilePending || undefined}
      aria-busy={pending || undefined}
      onClick={inertWhilePending ? undefined : onClick}
      className={cn(heavy ? "settlehex-ui-heavy-control" : cn(face, "settlehex-ui-focus"), className)}
      {...(heavy ? { faceClassName: face } : {})}
      {...props}
    >
      {sheen ? (
        <span
          aria-hidden="true"
          className="settlehex-ui-button-sheen pointer-events-none absolute inset-0 rounded-[inherit] opacity-0 animate-[settlehex-ui-cta-shimmer_3.4s_linear_infinite] motion-reduce:animate-none"
        />
      ) : null}
      <span className="relative z-10 inline-flex w-full min-w-0 items-center [justify-content:inherit] gap-ui-2">{content}</span>
    </Control>
  );
});
