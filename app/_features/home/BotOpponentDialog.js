"use client";

import React from "react";
import { Button } from "../../ui/Button";
import { Dialog } from "../../ui/Dialog";

export function BotOpponentDialog({ open, onClose, onChoose, opponents }) {
  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => { if (!nextOpen) onClose(); }}
      title="Choose an opponent"
      description="If a hosted opponent can’t choose a move, the game makes one automatically."
      maxWidthClassName="max-w-sm"
      bodyClassName="grid gap-ui-2"
      actions={<Button variant="ghost" onClick={onClose}>Cancel</Button>}
    >
      {opponents.map(({ key, displayName }) => (
        <Button
          key={key}
          variant="secondary"
          className="justify-start whitespace-normal text-left"
          onClick={() => onChoose(key)}
        >
          <span className="min-w-0 break-words">{displayName}</span>
        </Button>
      ))}
    </Dialog>
  );
}
