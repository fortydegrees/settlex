"use client";

import { useEffect, useState } from "react";
import { LinkIcon } from "@heroicons/react/20/solid";
import { Button } from "../../../ui/Button";

const COPY_LABELS = ["Copy invite link", "Copied", "Copy failed"];
const COPY_STATUS_RESET_MS = 2400;

// Copies the lobby's share link. Nobody reads the URL, so only the action
// shows. Relative paths resolve against the current origin when pressed.
export function CopyInviteButton({ path }) {
  const [copyStatus, setCopyStatus] = useState("");

  // Update: the label settles back so the next copy confirms again.
  useEffect(() => {
    if (!copyStatus) return undefined;
    const timer = window.setTimeout(() => setCopyStatus(""), COPY_STATUS_RESET_MS);
    return () => window.clearTimeout(timer);
  }, [copyStatus]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(new URL(path, window.location.origin).toString());
      setCopyStatus("Copied");
    } catch {
      setCopyStatus("Copy failed");
    }
  };

  return (
    <Button type="button" variant="secondary" size="md" className="w-fit" aria-label={copyStatus || "Copy invite link"} disabled={!path} onClick={copy}>
      <LinkIcon aria-hidden="true" className="h-5 w-5 shrink-0" />
      {/* Every label shares one grid cell, so the button keeps the width of
          the longest and nothing beside it moves. */}
      <span className="grid">
        {COPY_LABELS.map((text) => (
          <span key={text} aria-hidden="true" className="invisible [grid-area:1/1]">{text}</span>
        ))}
        <span key={copyStatus || "idle"} role="status" className="settlehex-ui-motion-arrive [grid-area:1/1]">
          {copyStatus || "Copy invite link"}
        </span>
      </span>
    </Button>
  );
}
