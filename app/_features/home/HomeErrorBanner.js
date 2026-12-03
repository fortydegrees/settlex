"use client";

import { Button } from "../../ui/Button";
import { StatusBanner } from "../../ui/StatusBanner";

export function HomeErrorBanner({ error, onDismiss }) {
  return (
    <StatusBanner
      show={Boolean(error)}
      overlay
      overlayClassName="top-[5.25rem] sm:top-[6.25rem]"
      variant="danger"
      title="Lobby error"
      body={error}
      className="max-w-md"
      actions={
        <Button variant="subtle" size="sm" onClick={onDismiss}>
          Dismiss
        </Button>
      }
    />
  );
}
