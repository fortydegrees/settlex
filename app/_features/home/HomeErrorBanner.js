"use client";

import { StatusBanner } from "../../ui/StatusBanner";

export function HomeErrorBanner({ error, onDismiss, onRetry, retrying }) {
  return (
    <StatusBanner
      show={Boolean(error)}
      overlay
      overlayClassName="top-[5.25rem] sm:top-[6.25rem]"
      variant="danger"
      title={error}
      className="max-w-md"
      onRetry={onRetry}
      retrying={retrying}
      onDismiss={onDismiss}
    />
  );
}
