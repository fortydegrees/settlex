import {
  LOBBY_DISCARD_LIMIT_RANGE,
  LOBBY_PRESETS,
  LOBBY_VICTORY_POINTS_RANGE,
  applyLobbySettingsPatch,
  closestLobbyPreset,
  lobbySettingsEqual,
  lobbySettingsKey,
  matchLobbyPreset,
} from "../../../../lib/shared/lobbySettings.js";
import { LOBBY_STATUS, LOBBY_VISIBILITY } from "../../../../lib/shared/lobbyState.js";

export { LOBBY_DISCARD_LIMIT_RANGE, LOBBY_VICTORY_POINTS_RANGE };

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
  { value: "fast", label: "Fast", description: "25 seconds a turn, and quicker auto-moves." },
  { value: "standard", label: "Standard", description: "45 seconds a turn, plus time for each build." },
  { value: "long", label: "Long", description: "90 seconds a turn, and twice the time for everything else." },
  { value: "off", label: "Off", description: "No clock. A player who walks away stalls the game." },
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

export const describeLobbyVisibility = (visibility) =>
  visibility === LOBBY_VISIBILITY.PUBLIC ? "Public" : "Private";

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

// The line under the preset: what the preset is, or for a custom lobby,
// what was changed from the preset it came from.
export function describeLobbyPresetDetail(lobby) {
  if (lobby?.preset !== "custom") return choiceOf(LOBBY_PRESET_CHOICES, lobby?.preset)?.description ?? null;
  const changed = describeLobbySettings(lobby.settings, lobby.basePreset).filter((row) => row.changed);
  const base = labelOf(LOBBY_PRESET_CHOICES, lobby.basePreset ?? "duel");
  return `Changed from ${base}: ${changed.map((row) => row.label.toLowerCase()).join(", ")}.`;
}

// True when someone has just taken a seat in the host's own open lobby: the
// moment the host hears the join cue. First loads, people leaving and the host
// role changing hands stay quiet.
export function detectLobbyArrival(previous, next) {
  if (!previous || !next || previous.id !== next.id) return false;
  if (next.status !== LOBBY_STATUS.OPEN || !next.viewer?.isHost || !previous.viewer?.isHost) return false;
  return (next.seats?.length ?? 0) > (previous.seats?.length ?? 0);
}

const listInWords = (items) =>
  items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;

// What the host is asked before a preset replaces a custom lobby's settings:
// null when nothing custom would be lost.
export function describePresetSwitch(lobby, presetId) {
  if (lobby?.preset !== "custom" || !LOBBY_PRESETS[presetId]) return null;
  const label = labelOf(LOBBY_PRESET_CHOICES, presetId);
  const changing = describeLobbySettings(lobby.settings, presetId)
    .filter((row) => row.changed)
    .map((row) => row.label.toLowerCase());
  return {
    title: `Switch to ${label}?`,
    description: `Your ${listInWords(changing)} go back to ${label}'s settings.`,
    confirmLabel: `Use ${label}`,
  };
}

// Which screen a viewer sees.
export function resolveLobbyView(lobby) {
  if (!lobby || lobby.status === LOBBY_STATUS.CLOSED) return "closed";
  if (lobby.status === LOBBY_STATUS.STARTED) return lobby.viewer?.seated ? "playing" : "spectating";
  if (!lobby.viewer?.seated) return "visitor";
  return lobby.viewer.isHost ? "host" : "guest";
}

const isFull = (lobby) => (lobby?.seats?.length ?? 0) >= (lobby?.seatCount ?? 2);

export function describeLobbyStatus(lobby) {
  const view = resolveLobbyView(lobby);
  const hostName = lobby?.seats?.find((seat) => seat.isHost)?.name ?? "the host";
  const isPublic = lobby?.visibility === LOBBY_VISIBILITY.PUBLIC;
  const notReady = (lobby?.seats ?? []).filter((seat) => !seat.isHost && !seat.ready);
  const you = lobby?.seats?.find((seat) => seat.isYou);
  if (lobby?.starting && (view === "host" || view === "guest")) return "Starting the game…";
  switch (view) {
    case "host":
      if (!isFull(lobby)) {
        return isPublic
          ? "Your lobby is listed for anyone to join. You can share the link too."
          : "Share the link. Your friend's seat is waiting.";
      }
      if (notReady.length > 0) return `Waiting for ${notReady.map((seat) => seat.name).join(" and ")} to get ready.`;
      return "Everyone's ready. Start when you are.";
    case "guest":
      if (!you?.ready) return "Check the settings, then tell the host you're ready.";
      return `You're ready. Waiting for ${hostName} to start.`;
    case "visitor":
      if (isFull(lobby)) return "This lobby is full.";
      return isPublic ? `Join ${hostName}'s 1v1 game.` : `${hostName} invited you to a 1v1 game.`;
    case "playing":
    case "spectating":
      return "The game has started.";
    default:
      return lobby?.closedReason === "host-closed" ? "The host closed this lobby." : "Everyone left, so the lobby closed.";
  }
}

// The room renders queued host edits over the last authoritative snapshot.
export function applyLobbyPreview(lobby, patch) {
  if (resolveLobbyView(lobby) !== "host" || lobby.starting) return lobby;
  const settings = patch.settings ? applyLobbySettingsPatch(lobby.settings, patch.settings) : lobby.settings;
  const changed = !lobbySettingsEqual(settings, lobby.settings);
  const preset = matchLobbyPreset(settings);
  return {
    ...lobby,
    visibility: patch.visibility ?? lobby.visibility,
    settings,
    settingsKey: lobbySettingsKey(settings),
    preset,
    basePreset: preset === "custom" ? closestLobbyPreset(settings) : preset,
    seats: changed ? lobby.seats.map((seat) => seat.isHost ? seat : { ...seat, ready: false }) : lobby.seats,
    canStart: lobby.canStart && !changed,
  };
}
