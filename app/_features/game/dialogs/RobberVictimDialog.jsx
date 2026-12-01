"use client";

import { Button } from "../../../ui/Button";
import { Dialog } from "../../../ui/Dialog";

export default function RobberVictimDialog({ open, victims, playerNames, onChoose, onCancel }) {
  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => { if (!nextOpen) onCancel(); }}
      title="Steal a resource"
      description="Choose a player next to this tile."
      maxWidthClassName="max-w-sm"
      bodyClassName="grid gap-ui-2"
      actions={<Button variant="ghost" onClick={onCancel}>Choose another tile</Button>}
    >
      {victims.map((id) => (
        <Button key={id} variant="secondary" onClick={() => onChoose(id)}>
          {playerNames?.[id] ?? `Player ${id}`}
        </Button>
      ))}
    </Dialog>
  );
}
