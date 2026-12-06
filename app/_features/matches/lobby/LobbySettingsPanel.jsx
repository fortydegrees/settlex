"use client";

import { useState } from "react";
import { AlertDialog } from "../../../ui/AlertDialog";
import { Button } from "../../../ui/Button";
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
  describeLobbyPresetDetail,
  describePresetSwitch,
  describeLobbySettings,
} from "./lobbyPresentation";

function SettingField({ label, description, changed = false, children }) {
  return (
    <div className="grid content-start gap-ui-2">
      <div className="type-label text-ink-secondary">
        {label}
        {changed ? <span className="sr-only"> (changed)</span> : null}
        {changed ? <span aria-hidden="true" className="ml-ui-1 text-ink-brand">•</span> : null}
      </div>
      {children}
      {description ? <p className="type-caption text-ink-secondary">{description}</p> : null}
    </div>
  );
}

function Stepper({ label, value, range, unit, disabled, onChange }) {
  return (
    <div role="group" aria-label={label} className="settlehex-ui-inset flex w-fit items-center gap-ui-1 rounded-pill p-ui-1">
      <Button type="button" size="sm" variant="ghost" aria-label={`Fewer ${unit}`}
        disabled={disabled} aria-disabled={value <= range.min || undefined}
        onClick={() => { if (value > range.min) onChange(value - 1); }}>
        −
      </Button>
      <output aria-live="polite" className="min-w-ui-10 text-center type-action text-ink-primary">{value}</output>
      <Button type="button" size="sm" variant="ghost" aria-label={`More ${unit}`}
        disabled={disabled} aria-disabled={value >= range.max || undefined}
        onClick={() => { if (value < range.max) onChange(value + 1); }}>
        +
      </Button>
    </div>
  );
}

const choice = (choices, value) => choices.find((option) => option.value === value);

// Picking a preset over custom settings asks first, naming what would change.
function PresetField({ lobby, canEdit, disabled, onConfigure }) {
  const [confirming, setConfirming] = useState(null);
  const isCustom = lobby.preset === "custom";
  const applyPreset = (preset) => onConfigure({ settings: { preset } });
  const choosePreset = (preset) => {
    const question = describePresetSwitch(lobby, preset);
    if (question) setConfirming({ preset, ...question });
    else applyPreset(preset);
  };
  return (
    <SettingField label="Preset" description={describeLobbyPresetDetail(lobby)}>
      {canEdit ? (
        <>
          <Select aria-label="Preset" value={lobby.preset} disabled={disabled}
            onChange={(event) => choosePreset(event.target.value)}>
            {LOBBY_PRESET_CHOICES.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            {isCustom ? <option value="custom" disabled>Custom</option> : null}
          </Select>
          <AlertDialog
            open={Boolean(confirming)}
            onOpenChange={(open) => {
              if (!open) setConfirming(null);
            }}
            title={confirming?.title ?? ""}
            description={confirming?.description}
            confirmLabel={confirming?.confirmLabel}
            cancelLabel="Keep my settings"
            confirmVariant="primary"
            onConfirm={() => applyPreset(confirming.preset)}
          />
        </>
      ) : (
        <div className="type-action text-ink-primary">{describeLobbyPreset(lobby.preset, lobby.basePreset)}</div>
      )}
    </SettingField>
  );
}

function SettingsEditor({ lobby, disabled, onConfigure }) {
  const { settings } = lobby;
  const set = (key) => (value) => onConfigure({ settings: { [key]: value } });
  const changed = new Set(
    lobby.preset === "custom"
      ? describeLobbySettings(settings, lobby.basePreset).filter((row) => row.changed).map((row) => row.key)
      : []
  );
  return (
    <div className="grid gap-ui-5">
      <SettingField label="Board" changed={changed.has("board")} description={choice(LOBBY_BOARD_CHOICES, settings.board)?.description}>
        <Select aria-label="Board" value={settings.board} disabled={disabled} onChange={(event) => set("board")(event.target.value)}>
          {LOBBY_BOARD_CHOICES.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </Select>
      </SettingField>
      <SettingField label="Dice" changed={changed.has("dice")} description={choice(LOBBY_DICE_CHOICES, settings.dice)?.description}>
        <SegmentedControl label="Dice" options={LOBBY_DICE_CHOICES} value={settings.dice} disabled={disabled} onValueChange={set("dice")} />
      </SettingField>
      <SettingField label="Turn timer" changed={changed.has("timer")} description={choice(LOBBY_TIMER_CHOICES, settings.timer)?.description}>
        <SegmentedControl label="Turn timer" density="compact" options={LOBBY_TIMER_CHOICES} value={settings.timer} disabled={disabled} onValueChange={set("timer")} />
      </SettingField>
      <div className="grid gap-ui-5 sm:grid-cols-2">
        <SettingField label="Points to win" changed={changed.has("victoryPoints")}>
          <Stepper label="Points to win" unit="points" value={settings.victoryPoints} range={LOBBY_VICTORY_POINTS_RANGE}
            disabled={disabled} onChange={set("victoryPoints")} />
        </SettingField>
        <SettingField label="Discard limit" changed={changed.has("discardLimit")} description="Hold more than this when a 7 is rolled and you discard half.">
          <Stepper label="Discard limit" unit="cards" value={settings.discardLimit} range={LOBBY_DISCARD_LIMIT_RANGE}
            disabled={disabled} onChange={set("discardLimit")} />
        </SettingField>
      </div>
      <SettingField label="First player" changed={changed.has("firstPlayer")} description={choice(LOBBY_FIRST_PLAYER_CHOICES, settings.firstPlayer)?.description}>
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

// The host edits every setting in place: a preset fills them all in, and
// changing any one makes the lobby Custom. Everyone else sees the same
// settings as a compact read-only summary.
export function LobbySettingsPanel({ lobby, canEdit = false, pending = false, onConfigure }) {
  return (
    <section aria-labelledby="lobby-settings-heading" className="grid content-start gap-ui-4">
      <h2 id="lobby-settings-heading" className="settlehex-ui-heading">Game settings</h2>

      <PresetField lobby={lobby} canEdit={canEdit} disabled={pending} onConfigure={onConfigure} />

      {canEdit ? (
        <>
          <SettingsEditor lobby={lobby} disabled={pending} onConfigure={onConfigure} />
          <div className="grid gap-ui-1 border-t border-edge-subtle pt-ui-4">
            <Switch checked={lobby.visibility === "private"} disabled={pending}
              onCheckedChange={(isPrivate) => onConfigure({ visibility: isPrivate ? "private" : "public" })}>
              Private
            </Switch>
            <p className="type-caption text-ink-secondary">
              {lobby.visibility === "private"
                ? "Only people with the link can join or watch."
                : "Listed on the Lobbies page for anyone to join or watch."}
            </p>
          </div>
        </>
      ) : (
        <SettingsSummary lobby={lobby} />
      )}
    </section>
  );
}
