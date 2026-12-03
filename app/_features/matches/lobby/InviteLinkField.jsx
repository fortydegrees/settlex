"use client";

import { useEffect, useState } from "react";
import { Button } from "../../../ui/Button";

const COPY_LABELS = ["Copy link", "Copied", "Copy failed"];
const COPY_STATUS_RESET_MS = 2400;

// The lobby's share link with a copy action. Relative paths resolve against the
// current origin after mount, so server and first client render agree.
export function InviteLinkField({ path, label = "Invite link", id = "lobby-invite-link" }) {
  const [url, setUrl] = useState(path);
  const [copyStatus, setCopyStatus] = useState("");

  useEffect(() => {
    setUrl(new URL(path, window.location.origin).toString());
  }, [path]);

  // Update: the label settles back so the next copy confirms again.
  useEffect(() => {
    if (!copyStatus) return undefined;
    const timer = window.setTimeout(() => setCopyStatus(""), COPY_STATUS_RESET_MS);
    return () => window.clearTimeout(timer);
  }, [copyStatus]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopyStatus("Copied");
    } catch {
      setCopyStatus("Copy failed");
    }
  };

  return (
    <div className="grid gap-ui-2">
      <label htmlFor={id} className="type-label text-ink-secondary">{label}</label>
      <div className="flex gap-ui-2">
        <input
          id={id}
          readOnly
          value={url}
          onFocus={(event) => event.target.select()}
          className="settlehex-ui-field min-w-0 flex-1"
        />
        <Button type="button" variant="secondary" size="md" className="shrink-0" onClick={copy}>
          {/* Every label shares one grid cell, so the button keeps the width of
              the longest and the field beside it never moves. */}
          <span className="grid">
            {COPY_LABELS.map((text) => (
              <span key={text} aria-hidden="true" className="invisible [grid-area:1/1]">{text}</span>
            ))}
            <span key={copyStatus || "idle"} role="status" className="settlehex-ui-motion-arrive [grid-area:1/1]">
              {copyStatus || "Copy link"}
            </span>
          </span>
        </Button>
      </div>
    </div>
  );
}
