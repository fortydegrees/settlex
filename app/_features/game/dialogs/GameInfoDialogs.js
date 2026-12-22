"use client";

import React from "react";
import { Button } from "../../../ui/Button";
import { Dialog } from "../../../ui/Dialog";
import { SegmentedControl } from "../../../ui/SegmentedControl";
import { RESOURCE_DISPLAY_OPTIONS } from "../hud/resourceDisplay";
import { Switch } from "../../../ui/Switch";
import { Tabs, TabsList, TabsPanel } from "../../../ui/Tabs";
import { HowToPlay } from "../HowToPlay";

// State and match configuration stay in GameScreen; these are the same
// production compositions used by the isolated Storybook fixtures.
export function GameSettingsDialog({
  open,
  onOpenChange,
  isMuted,
  onToggleMute,
  resourceDisplay,
  onResourceDisplayChange,
  mobileConfirmations,
  themeId,
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Game settings"
      description="Preferences for this browser."
      maxWidthClassName="max-w-sm"
      actions={
        <Button variant="secondary" onClick={() => onOpenChange(false)} data-allow-interaction="true">
          Close
        </Button>
      }
    >
      <div className="space-y-ui-3">
        {/* Select: on/off is the shared switch, not a button that swaps colour. */}
        <div className="settlehex-ui-inset px-ui-2 py-ui-1">
          <Switch checked={!isMuted} onCheckedChange={() => onToggleMute?.()} data-allow-interaction="true">
            Audio
          </Switch>
        </div>
        <div className="settlehex-ui-inset grid gap-ui-2 px-ui-4 py-ui-3" data-allow-interaction="true">
          <span className="type-action-small text-ink-primary">Resource display</span>
          <SegmentedControl label="Resource display" options={RESOURCE_DISPLAY_OPTIONS}
            value={resourceDisplay} onValueChange={onResourceDisplayChange} />
        </div>
        {mobileConfirmations && (
          <div className="settlehex-ui-inset px-ui-2 py-ui-1" data-allow-interaction="true">
            <Switch checked={mobileConfirmations.confirmPurchase}
              onCheckedChange={checked => mobileConfirmations.change("confirmPurchase", checked)}>
              Confirm dev card purchases
            </Switch>
            <Switch checked={mobileConfirmations.holdToEndTurn}
              onCheckedChange={checked => mobileConfirmations.change("holdToEndTurn", checked)}>
              Hold to end turn
            </Switch>
          </div>
        )}
        <div className="settlehex-ui-inset flex items-center justify-between gap-ui-4 px-ui-4 py-ui-3">
          <span className="type-action-small text-ink-primary">Theme</span>
          <span className="min-w-0 break-words text-right type-label capitalize text-ink-secondary">{themeId}</span>
        </div>
      </div>
    </Dialog>
  );
}

const ruleTabs = [
  { value: "match", label: "This match" },
  { value: "guide", label: "How to play" },
];

function GameRulesContent({ rows, ruleset, themeId }) {
  const [tab, setTab] = React.useState("match");
  return (
    <Tabs value={tab} onValueChange={setTab} data-allow-interaction="true" className="flex min-h-0 flex-col">
      <TabsList label="Game rules" options={ruleTabs} className="mb-ui-4 shrink-0" />
      <TabsPanel value="match" className="overflow-y-auto overscroll-contain">
        <dl className="grid gap-ui-2">
          {rows.map(([label, value]) => (
            <div key={label} className="settlehex-ui-inset grid grid-cols-2 items-center gap-ui-4 px-ui-4 py-ui-3">
              <dt className="min-w-0 break-words type-action-small text-ink-primary">{label}</dt>
              <dd className="min-w-0 break-words text-right type-label text-ink-secondary">{value}</dd>
            </div>
          ))}
        </dl>
      </TabsPanel>
      <TabsPanel value="guide" className="overflow-y-auto overscroll-contain">
        <HowToPlay ruleset={ruleset} themeId={themeId} />
      </TabsPanel>
    </Tabs>
  );
}

export function GameRulesDialog({ open, onOpenChange, rows, ruleset, themeId }) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Game rules"
      showClose
      maxWidthClassName="max-w-md"
      className="flex flex-col"
      bodyClassName="flex min-h-0 flex-col"
    >
      <GameRulesContent rows={rows} ruleset={ruleset} themeId={themeId} />
    </Dialog>
  );
}
