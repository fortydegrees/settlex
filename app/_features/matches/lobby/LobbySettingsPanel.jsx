"use client";

import { useState } from "react";
import { ChevronDownIcon } from "@heroicons/react/24/outline";
import { Button } from "../../../ui/Button";
import { Disclosure } from "../../../ui/Disclosure";
import { SegmentedControl } from "../../../ui/SegmentedControl";
import { Select } from "../../../ui/Select";
import { Switch } from "../../../ui/Switch";
import {
  LOBBY_BOARD_CHOICES,
  LOBBY_DICE_CHOICES,
  LOBBY_DISCARD_LIMIT_RANGE,
  LOBBY_FIRST_PLAYER_CHOICES,
  LOBBY_PRESET_CHOICES,
  LOBBY_TIMER_CHOICES,
  LOBBY_VICTORY_POINTS_RANGE,
  describeLobbyPreset,
  describeLobbySettings,
} from "./lobbyPresentation";

function SettingField({ label, description, children }) {
  return (
    <div className="grid content-start gap-ui-2">
      <div className="type-label text-ink-secondary">{label}</div>
      {children}
      {description ? <p className="type-caption text-ink-secondary">{description}</p> : null}
    </div>
  );
}

function Stepper({ label, value, range, unit, disabled, onChange }) {
  return (
    <div role="group" aria-label={label} className="settlehex-ui-inset flex w-fit items-center gap-ui-1 rounded-pill p-ui-1">
      <Button type="button" size="sm" variant="ghost" aria-label={`Fewer ${unit}`}
        disabled={disabled || value <= range.min} onClick={() => onChange(value - 1)}>
        −
      </Button>
      <output aria-live="polite" className="min-w-ui-10 text-center type-action text-ink-primary">{value}</output>
      <Button type="button" size="sm" variant="ghost" aria-label={`More ${unit}`}
        disabled={disabled || value >= range.max} onClick={() => onChange(value + 1)}>
        +
      </Button>
    </div>
  );
}

const choice = (choices, value) => choices.find((option) => option.value === value);

function SettingsEditor({ lobby, disabled, onConfigure }) {
  const { settings } = lobby;
  const set = (key) => (value) => onConfigure({ settings: { [key]: value } });
  return (
    <div className="grid gap-ui-5 pt-ui-4">
      <SettingField label="Board" description={choice(LOBBY_BOARD_CHOICES, settings.board)?.description}>
        <Select aria-label="Board" value={settings.board} disabled={disabled} onChange={(event) => set("board")(event.target.value)}>
          {LOBBY_BOARD_CHOICES.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </Select>
      </SettingField>
      <SettingField label="Dice" description={choice(LOBBY_DICE_CHOICES, settings.dice)?.description}>
        <SegmentedControl label="Dice" options={LOBBY_DICE_CHOICES} value={settings.dice} disabled={disabled} onValueChange={set("dice")} />
      </SettingField>
      <SettingField label="Turn timer" description={choice(LOBBY_TIMER_CHOICES, settings.timer)?.description}>
        <SegmentedControl label="Turn timer" density="compact" options={LOBBY_TIMER_CHOICES} value={settings.timer} disabled={disabled} onValueChange={set("timer")} />
      </SettingField>
      <div className="grid gap-ui-5 sm:grid-cols-2">
        <SettingField label="Points to win">
          <Stepper label="Points to win" unit="points" value={settings.victoryPoints} range={LOBBY_VICTORY_POINTS_RANGE}
            disabled={disabled} onChange={set("victoryPoints")} />
        </SettingField>
        <SettingField label="Discard limit" description="Hold more than this when a 7 is rolled and you discard half.">
          <Stepper label="Discard limit" unit="cards" value={settings.discardLimit} range={LOBBY_DISCARD_LIMIT_RANGE}
            disabled={disabled} onChange={set("discardLimit")} />
        </SettingField>
      </div>
      <SettingField label="First player" description={choice(LOBBY_FIRST_PLAYER_CHOICES, settings.firstPlayer)?.description}>
        <SegmentedControl label="First player" options={LOBBY_FIRST_PLAYER_CHOICES} value={settings.firstPlayer} disabled={disabled} onValueChange={set("firstPlayer")} />
      </SettingField>
    </div>
  );
}

function SettingsSummary({ lobby }) {
  const rows = describeLobbySettings(lobby.settings, lobby.basePreset);
  const custom = lobby.preset === "custom";
  return (
    <dl className="grid grid-cols-2 gap-ui-2 sm:grid-cols-3">
      {rows.map((row) => (
        <div key={row.key} className="settlehex-ui-inset grid min-w-0 gap-ui-0.5 px-ui-3 py-ui-2">
          <dt className="truncate type-caption text-ink-secondary">{row.label}</dt>
          <dd className="truncate type-label text-ink-primary">
            {row.value}
            {custom && row.changed ? <span className="sr-only"> (changed)</span> : null}
            {custom && row.changed ? <span aria-hidden="true" className="ml-ui-1 text-ink-brand">•</span> : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}

// Everyone sees the preset and a summary of every setting. The host picks a
// preset in one tap and can open "Customise" to change any single setting.
export function LobbySettingsPanel({ lobby, canEdit = false, pending = false, onConfigure }) {
  const [open, setOpen] = useState(false);
  const presetValue = lobby.preset === "custom" ? null : lobby.preset;
  return (
    <section aria-labelledby="lobby-settings-heading" className="grid content-start gap-ui-3">
      <div className="flex items-baseline justify-between gap-ui-3">
        <h2 id="lobby-settings-heading" className="settlehex-ui-heading">Game settings</h2>
        <span className="truncate type-label text-ink-secondary">{describeLobbyPreset(lobby.preset, lobby.basePreset)}</span>
      </div>

      {canEdit ? (
        <SegmentedControl label="Preset" options={LOBBY_PRESET_CHOICES} value={presetValue} disabled={pending}
          onValueChange={(preset) => onConfigure({ settings: { preset } })} />
      ) : null}

      <SettingsSummary lobby={lobby} />

      {canEdit ? (
        <>
          <Switch checked={lobby.visibility === "private"} disabled={pending}
            onCheckedChange={(isPrivate) => onConfigure({ visibility: isPrivate ? "private" : "public" })}>
            Private
          </Switch>
          <p className="-mt-ui-2 type-caption text-ink-secondary">
            {lobby.visibility === "private"
              ? "Only people with the link can join or watch."
              : "Listed on the Lobbies page for anyone to join or watch."}
          </p>
          <Disclosure
            open={open}
            onOpenChange={setOpen}
            className="border-t border-edge-subtle pt-ui-3"
            trigger={
              <button type="button" className="settlehex-ui-focus flex min-h-[2.75rem] w-full items-center justify-between gap-ui-2 rounded-control px-ui-1 type-action-small text-ink-primary hover:bg-surface-hover">
                Customise
                <ChevronDownIcon aria-hidden="true" className={`settlehex-ui-disclosure-indicator h-4 w-4 ${open ? "rotate-180" : ""}`} />
              </button>
            }
          >
            <SettingsEditor lobby={lobby} disabled={pending} onConfigure={onConfigure} />
          </Disclosure>
        </>
      ) : null}
    </section>
  );
}
