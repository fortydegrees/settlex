import React from "react";
import { ExclamationCircleIcon, InformationCircleIcon, XMarkIcon } from "@heroicons/react/20/solid";
import { Button } from "./Button";
import { IconButton } from "./IconButton";
import { cn } from "./cn";
import { Presence } from "./Presence";

const VARIANT_STYLES = {
  neutral: {
    container:
      "settlehex-ui-banner-neutral",
    indicator:
      "settlehex-ui-banner-marker",
    title: "settlehex-ui-banner-title",
    body: "settlehex-ui-banner-body",
  },
  danger: {
    container:
      "settlehex-ui-banner-danger",
    indicator:
      "settlehex-ui-banner-marker",
    title: "settlehex-ui-banner-title",
    body: "settlehex-ui-banner-body",
  },
};

export function Banner({
  variant = "neutral",
  title,
  body = null,
  actions = null,
  onDismiss,
  onRetry,
  retrying = false,
  className = "",
  show,
}) {
  // With `show`, the banner arrives and leaves (folding its space) instead of
  // popping; callers may stop passing content once show is false.
  if (show !== undefined) {
    return (
      <Presence show={show} collapse>
        {show ? (
          <Banner variant={variant} title={title} body={body} actions={actions} className={className}
            onDismiss={onDismiss} onRetry={onRetry} retrying={retrying} />
        ) : null}
      </Presence>
    );
  }
  // One short message, with recovery and dismissal in the same row on phones.
  if (onDismiss && !body && !actions) {
    const error = variant === "danger";
    const Icon = error ? ExclamationCircleIcon : InformationCircleIcon;
    return (
      <div className={cn("settlehex-ui-pane flex items-center gap-ui-2 py-ui-1.5 pl-ui-4 pr-ui-1.5", className)}>
        <Icon aria-hidden="true" className={cn("h-5 w-5 shrink-0", error ? "text-ink-danger" : "text-ink-link")} />
        <span role={error ? "alert" : "status"} className="min-w-0 flex-1 break-words py-ui-1 type-label text-ink-primary">
          {title}
        </span>
        {onRetry && (
          <Button variant="subtle" size="sm" pending={retrying} aria-label={retrying ? "Retrying…" : "Retry"}
            pendingFocusable onClick={onRetry}>Retry</Button>
        )}
        <IconButton variant="ghost" aria-label="Dismiss" disabled={retrying} onClick={onDismiss}>
          <XMarkIcon aria-hidden="true" />
        </IconButton>
      </div>
    );
  }
  const styles = VARIANT_STYLES[variant] ?? VARIANT_STYLES.neutral;
  const hasBody = Boolean(body);

  return (
    <div
      className={cn(
        `flex flex-col gap-ui-3 rounded-control border px-ui-4 ${
          hasBody ? "py-ui-3" : "py-ui-2.5"
        } text-ink-primary sm:flex-row sm:items-start`,
        styles.container,
        className
      )}
    >
      <div className="flex min-w-0 flex-1 items-start gap-ui-4">
        <span
          aria-hidden="true"
          className={cn("mt-ui-1.5 h-2 w-2 shrink-0 rounded-pill", styles.indicator)}
        />

        <div className="min-w-0 flex-1">
          <div className={cn("type-action-small", styles.title)}>
            {title}
          </div>
          {hasBody ? <div className={cn("mt-ui-0.5 type-body-small", styles.body)}>{body}</div> : null}
        </div>
      </div>

      {actions ? (
        <div className="flex w-full flex-col gap-ui-2 sm:w-auto sm:flex-row sm:items-center sm:justify-end sm:[&>*]:w-auto [&>*]:w-full">
          {actions}
        </div>
      ) : null}
    </div>
  );
}
