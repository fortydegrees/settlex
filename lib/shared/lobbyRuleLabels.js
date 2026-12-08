import { LOBBY_PRESETS } from "./lobbySettings.js";

export const LOBBY_PRESET_CHOICES = Object.freeze([
  { value: "duel", label: "Duel", description: "15 points on a fair two-player board, with balanced dice." },
  { value: "standard", label: "Standard", description: "10 points on a shuffled classic island, with random dice." },
]);

export const LOBBY_BOARD_CHOICES = Object.freeze([
  { value: "duel-fair-official-v1", label: "Fair classic", description: "The classic island, from boards balanced for two players." },
  { value: "duel-fair-freeform-v1", label: "Fair freeform", description: "Boards balanced for two players, with freeform coastlines." },
  { value: "generated-official-spiral-v1", label: "Classic shuffle", description: "The classic island shuffled, numbers laid in the official spiral." },
  { value: "generated-random-v1", label: "Anything goes", description: "Tiles, numbers and ports all placed at random. No balancing." },
]);

export const LOBBY_DICE_CHOICES = Object.freeze([
  { value: "balanced", label: "Balanced", description: "Drawn from a shuffled deck of all 36 rolls. Sevens are shared fairly." },
  { value: "random", label: "Random", description: "Two real dice. Anything can happen, streaks included." },
]);

export const LOBBY_TIMER_CHOICES = Object.freeze([
  { value: "fast", label: "Fast", short: "25s", description: "25 seconds a turn, and quicker auto-moves." },
  { value: "standard", label: "Standard", short: "45s", description: "45 seconds a turn, plus time for each build." },
  { value: "long", label: "Long", short: "90s", description: "90 seconds a turn, and twice the time for everything else." },
  { value: "off", label: "Off", short: "No clock", description: "No clock. A player who walks away stalls the game." },
]);

export const LOBBY_FIRST_PLAYER_CHOICES = Object.freeze([
  { value: "random", label: "Random", description: "Decided when the game starts." },
  { value: "host", label: "Host", description: "The host places first." },
  { value: "guest", label: "Guest", description: "The guest places first." },
]);

const labelOf = (choices, value) => choices.find((choice) => choice.value === value)?.label ?? value;
const choiceOf = (choices, value) => choices.find((choice) => choice.value === value) ?? null;

export const describeLobbyPreset = (preset, basePreset) =>
  preset === "custom"
    ? `Custom · from ${labelOf(LOBBY_PRESET_CHOICES, basePreset ?? "duel")}`
    : labelOf(LOBBY_PRESET_CHOICES, preset);

// One row per setting, in the order the settings panel shows them. `changed`
// marks a value that differs from the preset the lobby started from, so a
// custom lobby says what's custom about it.
export function describeLobbySettings(settings, basePreset = "duel") {
  const base = LOBBY_PRESETS[basePreset] ?? LOBBY_PRESETS.duel;
  const row = (key, label, value, choice) => ({
    key,
    label,
    value,
    description: choice?.description ?? null,
    changed: settings?.[key] !== base[key],
  });
  return [
    row("board", "Board", labelOf(LOBBY_BOARD_CHOICES, settings?.board), choiceOf(LOBBY_BOARD_CHOICES, settings?.board)),
    row("dice", "Dice", labelOf(LOBBY_DICE_CHOICES, settings?.dice), choiceOf(LOBBY_DICE_CHOICES, settings?.dice)),
    row("timer", "Turn timer", labelOf(LOBBY_TIMER_CHOICES, settings?.timer), choiceOf(LOBBY_TIMER_CHOICES, settings?.timer)),
    row("victoryPoints", "Points to win", `${settings?.victoryPoints ?? "—"}`),
    row("discardLimit", "Discard limit", `${settings?.discardLimit ?? "—"} cards`),
    row("firstPlayer", "First player", labelOf(LOBBY_FIRST_PLAYER_CHOICES, settings?.firstPlayer), choiceOf(LOBBY_FIRST_PLAYER_CHOICES, settings?.firstPlayer)),
  ];
}
