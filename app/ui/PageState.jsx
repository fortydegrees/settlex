import React from "react";
import {
  ExclamationTriangleIcon,
  MapIcon,
  UserCircleIcon,
} from "@heroicons/react/24/outline";
import { cn } from "./cn";
import { Button } from "./Button";

const VARIANTS = {
  empty: {
    Icon: null,
    title: "Nothing here yet",
    body: null,
  },
  error: {
    Icon: ExclamationTriangleIcon,
    title: "This didn't load",
    body: "Check your connection and try again.",
  },
  signedOut: {
    Icon: UserCircleIcon,
    title: "Log in to see this",
    body: "Your games and stats are kept with your account.",
  },
  notFound: {
    Icon: MapIcon,
    title: "We couldn't find that page",
    body: "The link may be old, or the page may have moved.",
  },
};

// What a page section shows instead of its content: nothing yet (empty), a
// failed load (error, with retry), or content that needs an account
// (signedOut). Errors while older content is still on screen use Banner instead.
// Its title is an h3, right inside a titled PageSection (h2); set
// `headingLevel={2}` where it sits straight under the PageHeader's h1 (an
// untitled section or no section), and `headingLevel={1}` when the state is
// the whole page (not found, page error).
export function PageState({
  variant = "empty",
  title,
  artwork = null,
  body,
  actions = null,
  onRetry,
  retrying = false,
  onSignIn,
  headingLevel = 3,
  className = "",
}) {
  const Heading = `h${Math.min(6, Math.max(1, Number(headingLevel) || 3))}`;
  const preset = VARIANTS[variant] ?? VARIANTS.empty;
  const { Icon } = preset;
  const resolvedBody = body === undefined ? preset.body : body;
  let resolvedActions = actions;
  if (!resolvedActions && variant === "error" && onRetry) {
    resolvedActions = (
      <Button variant="secondary" size="sm" pending={retrying} pendingLabel="Retrying…" onClick={onRetry}>
        Try again
      </Button>
    );
  }
  if (!resolvedActions && variant === "signedOut" && onSignIn) {
    resolvedActions = (
      <Button variant="primary" size="sm" onClick={onSignIn}>
        Log in
      </Button>
    );
  }

  return (
    <div
      role={variant === "error" ? "alert" : undefined}
      data-variant={variant}
      className={cn("settlehex-ui-page-state flex flex-col items-center px-ui-4 py-ui-10 text-center sm:py-ui-12", className)}
    >
      {artwork ?? (Icon && (
        <span className="settlehex-ui-page-state-icon grid h-12 w-12 place-items-center rounded-pill" aria-hidden="true">
          <Icon className="h-6 w-6" />
        </span>
      ))}
      <Heading className={cn("type-section text-ink-primary", (artwork || Icon) && "mt-ui-3")}>{title ?? preset.title}</Heading>
      {resolvedBody ? <p className="mt-ui-1 max-w-sm type-body-small text-ink-secondary">{resolvedBody}</p> : null}
      {resolvedActions ? (
        <div className="mt-ui-5 flex flex-wrap items-center justify-center gap-ui-2">{resolvedActions}</div>
      ) : null}
    </div>
  );
}

// A quiet placeholder bar for loading layouts outside DataList (headers,
// stat tiles). Size it with width/height utilities; it never carries content.
export function Skeleton({ className = "" }) {
  return <span aria-hidden="true" className={cn("settlehex-ui-skeleton block rounded-pill", className)} />;
}
