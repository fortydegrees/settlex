import {
  LOBBY_DISCARD_LIMIT_RANGE,
  LOBBY_PRESETS,
  LOBBY_VICTORY_POINTS_RANGE,
  changeLobbyRules,
  lobbySettingsEqual,
  lobbySettingsKey,
} from "../../../../lib/shared/lobbySettings.js";
import { LOBBY_STATUS, LOBBY_VISIBILITY } from "../../../../lib/shared/lobbyState.js";

import { describeLobbyPreset, describeLobbySettings } from "../../../../lib/shared/lobbyRuleLabels.js";

export { LOBBY_DISCARD_LIMIT_RANGE, LOBBY_VICTORY_POINTS_RANGE };
export * from "../../../../lib/shared/lobbyRuleLabels.js";

export const describeLobbyVisibility = (visibility) =>
  visibility === LOBBY_VISIBILITY.PUBLIC ? "Public" : "Private";

// True when someone has just taken a seat in the host's own open lobby: the
// moment the host hears the join cue. First loads, people leaving and the host
// role changing hands stay quiet.
export function detectLobbyArrival(previous, next) {
  if (!previous || !next || previous.id !== next.id) return false;
  if (next.status !== LOBBY_STATUS.OPEN || !next.viewer?.isHost || !previous.viewer?.isHost) return false;
  return (next.seats?.length ?? 0) > (previous.seats?.length ?? 0);
}

// A link to an already-started room, a spectator and a seat recovery all
// skip the opening. Only a player present for this start has pieces to lift.
export function isFreshLobbyStart(previous, next) {
  return Boolean(previous?.status === LOBBY_STATUS.OPEN && previous.viewer?.seated &&
    previous.id === next?.id && next?.status === LOBBY_STATUS.STARTED &&
    next.viewer?.seated && next.gameMatchID);
}

const listInWords = (items) =>
  items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;

// What the host is asked before a preset replaces a custom lobby's settings:
// null when nothing custom would be lost.
export function describePresetSwitch(lobby, presetId) {
  if (!lobby || !LOBBY_PRESETS[presetId]) return null;
  const label = describeLobbyPreset(presetId);
  if (lobby.preset !== "custom") return null;
  const changing = describeLobbySettings(lobby.settings, presetId)
    .filter((row) => row.changed)
    .map((row) => row.label.toLowerCase());
  if (!changing.length) return null;
  return {
    title: presetId === lobby.basePreset ? `Reset to ${label} defaults?` : `Switch to ${label}?`,
    description: `Resets ${listInWords(changing)}.`,
    confirmLabel: presetId === lobby.basePreset ? "Reset rules" : `Use ${label}`,
  };
}

// Which screen a viewer sees.
export function resolveLobbyView(lobby) {
  if (lobby?.status === "kicked") return "kicked";
  if (!lobby || lobby.status === LOBBY_STATUS.CLOSED) return "closed";
  if (lobby.status === LOBBY_STATUS.STARTED) return lobby.viewer?.seated ? "playing" : "spectating";
  if (!lobby.viewer?.seated) return "visitor";
  return lobby.viewer.isHost ? "host" : "guest";
}

export function describeLobbyHeadline(lobby) {
  const view = resolveLobbyView(lobby);
  if (view === "closed") return {
    title: "This lobby has closed",
    hint: lobby?.closedReason === "host-closed" ? "The host closed it" : "Everyone left",
  };
  if (view === "playing" || view === "spectating") return { title: "The game has started", hint: "" };
  const host = lobby.seats.find((seat) => seat.isHost);
  return { title: host?.name ? `${host.name}’s lobby` : host?.isYou ? "Your lobby" : "Game lobby", hint: "" };
}

// The room renders queued host edits over the last authoritative snapshot.
export function applyLobbyPreview(lobby, patch) {
  if (resolveLobbyView(lobby) !== "host" || lobby.starting) return lobby;
  const rules = patch.settings != null
    ? changeLobbyRules(lobby, patch) : { settings: lobby.settings, rulePreferences: lobby.rulePreferences };
  const { settings, rulePreferences } = rules;
  const basePreset = rulePreferences?.basePreset ?? lobby.basePreset;
  const changed = !lobbySettingsEqual(settings, lobby.settings);
  return {
    ...lobby, ...rules, basePreset,
    visibility: patch.visibility ?? lobby.visibility,
    settingsKey: lobbySettingsKey(settings),
    preset: lobbySettingsEqual(settings, LOBBY_PRESETS[basePreset]) ? basePreset : "custom",
    seats: changed ? lobby.seats.map((seat) => seat.isHost ? seat : { ...seat, ready: false }) : lobby.seats,
    canStart: lobby.canStart && !changed,
  };
}
