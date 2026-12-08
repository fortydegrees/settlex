"use client";

import { useState } from "react";
import { CheckIcon, ChevronDownIcon } from "@heroicons/react/20/solid";
import { LOBBY_PRESETS } from "../../../../lib/shared/lobbySettings";
import { Button } from "../../../ui/Button";
import { AlertDialog } from "../../../ui/AlertDialog";
import { Tooltip, TooltipProvider } from "../../../ui/Tooltip";
import { Slider } from "../../../ui/Slider";
import { Popover } from "../../../ui/Popover";
import { SegmentedControl } from "../../../ui/SegmentedControl";
import { SelectableRow } from "../../../ui/SelectableRow";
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
  describePresetSwitch,
} from "./lobbyPresentation";
import { BoardArt, DiceArt, DiscardArt, FirstPlayerArt, PointsArt, TimerArt } from "./LobbyRuleArt";
import styles from "./LobbyRoom.module.css";

const choiceOf = (choices, value) => choices.find((choice) => choice.value === value) ?? null;

// Each rule: its tile value, its art, and how the host changes it. A rule with
// choices opens a list of them; a number opens a slider.
const RULES = [
  {
    key: "board",
    label: "Board",
    choices: LOBBY_BOARD_CHOICES,
    art: (value, _seats, small) => <BoardArt board={value} small={small} />,
  },
  {
    key: "dice",
    label: "Dice",
    choices: LOBBY_DICE_CHOICES,
    art: (value, _seats, small) => <DiceArt dice={value} small={small} />,
  },
  {
    key: "timer",
    label: "Turn timer",
    choices: LOBBY_TIMER_CHOICES,
    display: (value) => choiceOf(LOBBY_TIMER_CHOICES, value)?.short ?? value,
    art: (value, _seats, small) => <TimerArt timer={value} small={small} />,
  },
  {
    key: "victoryPoints",
    label: "Points to win",
    range: LOBBY_VICTORY_POINTS_RANGE,
    unit: "points",
    description: "The first player to reach this many points wins.",
    display: (value) => `${value}`,
    art: () => <PointsArt />,
  },
  {
    key: "discardLimit",
    label: "Discard limit",
    range: LOBBY_DISCARD_LIMIT_RANGE,
    unit: "cards",
    description: "Hold more cards than this when a 7 is rolled and you discard half.",
    display: (value) => `${value} cards`,
    art: () => <DiscardArt />,
  },
  {
    key: "firstPlayer",
    label: "Goes first",
    choices: LOBBY_FIRST_PLAYER_CHOICES,
    art: (value, seats, small) => (
      <FirstPlayerArt firstPlayer={value} hostColor={seats.hostColor} guestColor={seats.guestColor} small={small} />
    ),
  },
];

const displayOf = (rule, value) => rule.display?.(value) ?? choiceOf(rule.choices ?? [], value)?.label ?? `${value}`;

function RuleChoices({ rule, value, seats, pending, onPick }) {
  return (
    <div role="group" aria-label={rule.label} className="grid gap-ui-1">
      {rule.choices.map((choice) => (
        <SelectableRow key={choice.value} current={choice.value === value} disabled={pending}
          onActivate={() => onPick(choice.value)} className="grid grid-cols-[4.5rem_minmax(0,1fr)_1.25rem] items-center gap-ui-3 p-ui-2 text-left">
          <span className="grid place-items-center">{rule.art(choice.value, seats, true)}</span>
          <span className="grid gap-ui-0.5">
            <span className="type-action text-ink-primary">{choice.label}</span>
            <span className="type-caption text-ink-secondary">{choice.description}</span>
          </span>
          {choice.value === value ? <CheckIcon aria-hidden="true" className="h-5 w-5 text-ink-link" /> : <span />}
        </SelectableRow>
      ))}
    </div>
  );
}

function RuleTile({ rule, lobby, seats, canEdit, pending, changed, onConfigure }) {
  const [open, setOpen] = useState(false);
  const value = lobby.settings[rule.key];
  const display = displayOf(rule, value);
  const description = rule.description ?? choiceOf(rule.choices ?? [], value)?.description;
  const set = (next) => onConfigure({ settings: { [rule.key]: next } });
  const baseline = changed ? `${describeLobbyPreset(lobby.basePreset)} default: ${displayOf(rule, LOBBY_PRESETS[lobby.basePreset][rule.key])}` : "";
  const label = [`${rule.label}: ${display}`, baseline].filter(Boolean).join(". ");

  const content = <>
    <span aria-hidden="true" className={styles.changed} data-changed={changed} />
    {canEdit && <ChevronDownIcon aria-hidden="true" className={styles.tileMarker} />}
    <span aria-hidden="true" className={styles.tileArt}>{rule.art(value, seats, false)}</span>
    <span className="max-w-full truncate type-action-small text-ink-primary md:type-section">{display}</span>
    <span className="max-w-full truncate type-caption text-ink-secondary">{rule.label}</span>
  </>;

  if (!canEdit) return (
    <Tooltip label={[description, baseline].filter(Boolean).join(" ")} triggerAriaLabel={[label, description].filter(Boolean).join(". ")} className="max-w-[min(16rem,calc(100vw-2rem))]">
      <div role="group" tabIndex={0} className={`settlehex-ui-focus ${styles.tile}`}>{content}</div>
    </Tooltip>
  );

  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      triggerAriaLabel={`${label}. Change`}
      triggerClassName={styles.tile}
      triggerContent={content}
      className="max-w-[min(24rem,calc(100vw-2rem))]"
    >
      <div className="grid gap-ui-3">
        {baseline && <div className="px-ui-1 type-caption text-ink-link">{baseline}</div>}
        {!rule.range && <div className="px-ui-1 type-label text-ink-secondary">{rule.label}</div>}
        {rule.choices ? (
          <RuleChoices rule={rule} value={value} seats={seats} pending={pending}
            onPick={(next) => {
              setOpen(false);
              if (next !== value) set(next);
            }} />
        ) : (
          <div className="grid gap-ui-3 px-ui-1 pb-ui-1">
            <Slider label={rule.label} unit={rule.unit} value={value} {...rule.range} disabled={pending} onCommit={set} />
            {description ? <p className="type-body-small text-ink-secondary">{description}</p> : null}
          </div>
        )}
      </div>
    </Popover>
  );
}

const PRESET_OPTIONS = [
  ...LOBBY_PRESET_CHOICES.map(({ value, label }) => ({ value, label })),
];

// The host picks a preset in one tap; changing any tile makes the lobby
// Custom. Picking a preset over custom rules asks first, naming what changes.
function PresetControl({ lobby, canEdit, pending, onConfigure }) {
  const [confirming, setConfirming] = useState(null);
  if (!canEdit) {
    return <div className="type-action text-ink-link">{describeLobbyPreset(lobby.preset, lobby.basePreset)}</div>;
  }
  const applyPreset = (preset) => onConfigure({ settings: { preset } });
  const requestPreset = (preset) => {
    const question = describePresetSwitch(lobby, preset);
    if (question) setConfirming({ preset, ...question });
    else applyPreset(preset);
  };
  return (
    <>
      <div className="flex max-w-full flex-wrap items-center gap-ui-2">
        <SegmentedControl label="Preset" options={PRESET_OPTIONS} value={lobby.basePreset} disabled={pending}
          onValueChange={(preset) => { if (preset !== lobby.basePreset) requestPreset(preset); }} />
        <Button variant="subtle" size="sm" disabled={pending || lobby.preset !== "custom"}
          onClick={() => requestPreset(lobby.basePreset)}>Reset</Button>
      </div>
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
  );
}

export function LobbyRuleTiles({ lobby, canEdit = false, pending = false, onConfigure }) {
  const changed = new Set(
    lobby.preset === "custom"
      ? describeLobbySettings(lobby.settings, lobby.basePreset).filter((row) => row.changed).map((row) => row.key)
      : []
  );
  const host = lobby.seats.find((seat) => seat.isHost);
  const guest = lobby.seats.find((seat) => !seat.isHost);
  const seats = { hostColor: host?.color ?? null, guestColor: guest?.color ?? null };
  return (
    <section aria-labelledby="lobby-rules-heading" className="grid gap-ui-3">
      <div className="flex flex-wrap items-center justify-between gap-ui-3">
        <h2 id="lobby-rules-heading" className="type-title text-ink-primary">Rules</h2>
        <PresetControl lobby={lobby} canEdit={canEdit} pending={pending} onConfigure={onConfigure} />
      </div>
      <TooltipProvider>
        <div className="grid grid-cols-3 gap-ui-2 md:grid-cols-6 md:gap-ui-3">
          {RULES.map((rule) => (
            <RuleTile key={rule.key} rule={rule} lobby={lobby} seats={seats} canEdit={canEdit} pending={pending}
              changed={changed.has(rule.key)} onConfigure={onConfigure} />
          ))}
        </div>
      </TooltipProvider>
    </section>
  );
}
