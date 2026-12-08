// A lobby's game settings: what the host can change while people wait, and how
// those choices become the setupData of the match created at Start.
//
// Every setting maps onto something the game already reads per match:
//   board          -> setupData.boardSourceId
//   dice           -> setupData.rules.diceMode           (core.ruleset.diceMode)
//   victoryPoints  -> setupData.rules.victoryPointsToWin (core.ruleset)
//   discardLimit   -> setupData.rules.discardLimit       (core.ruleset)
//   timer          -> setupData.gameSettings.turnTimer   (server TimerManager)
//   firstPlayer    -> which lobby seat becomes game seat "0"
//
// Effective rules determine gameplay. The lobby separately remembers its
// selected baseline and any custom edits paused by the host.

export const LOBBY_BOARD_IDS = Object.freeze([
  "duel-fair-official-v1",
  "duel-fair-freeform-v1",
  "generated-official-spiral-v1",
  "generated-random-v1",
]);

export const LOBBY_DICE_IDS = Object.freeze(["balanced", "random"]);

export const LOBBY_TIMER_IDS = Object.freeze(["fast", "standard", "long", "off"]);

export const LOBBY_FIRST_PLAYER_IDS = Object.freeze(["random", "host", "guest"]);

export const LOBBY_VICTORY_POINTS_RANGE = Object.freeze({ min: 5, max: 20 });
export const LOBBY_DISCARD_LIMIT_RANGE = Object.freeze({ min: 5, max: 15 });

export const LOBBY_PRESETS = Object.freeze({
  duel: Object.freeze({
    board: "duel-fair-official-v1",
    dice: "balanced",
    timer: "standard",
    victoryPoints: 15,
    discardLimit: 9,
    firstPlayer: "random",
  }),
  standard: Object.freeze({
    board: "generated-official-spiral-v1",
    dice: "random",
    timer: "standard",
    victoryPoints: 10,
    discardLimit: 7,
    firstPlayer: "random",
  }),
});

export const LOBBY_PRESET_IDS = Object.freeze(Object.keys(LOBBY_PRESETS));
export const DEFAULT_LOBBY_PRESET_ID = "duel";
export const LOBBY_CUSTOM_PRESET_ID = "custom";

export const LOBBY_SETTING_KEYS = Object.freeze(Object.keys(LOBBY_PRESETS.duel));

export class LobbySettingsError extends Error {
  constructor(message) {
    super(message);
    this.name = "LobbySettingsError";
    this.status = 400;
    this.code = "INVALID_LOBBY_SETTINGS";
  }
}

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

const readChoice = (value, allowed, field) => {
  if (!allowed.includes(value)) throw new LobbySettingsError(`Unsupported ${field}.`);
  return value;
};

const readWholeNumber = (value, { min, max }, field) => {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new LobbySettingsError(`${field} must be a whole number from ${min} to ${max}.`);
  }
  return value;
};

const readSetting = (key, value) => {
  switch (key) {
    case "board": return readChoice(value, LOBBY_BOARD_IDS, "board");
    case "dice": return readChoice(value, LOBBY_DICE_IDS, "dice");
    case "timer": return readChoice(value, LOBBY_TIMER_IDS, "turn timer");
    case "firstPlayer": return readChoice(value, LOBBY_FIRST_PLAYER_IDS, "first player");
    case "victoryPoints": return readWholeNumber(value, LOBBY_VICTORY_POINTS_RANGE, "Victory points");
    case "discardLimit": return readWholeNumber(value, LOBBY_DISCARD_LIMIT_RANGE, "Discard limit");
    default: throw new LobbySettingsError(`Unknown setting: ${key}.`);
  }
};

export const resolveLobbyPreset = (presetId = DEFAULT_LOBBY_PRESET_ID) => {
  if (!Object.hasOwn(LOBBY_PRESETS, presetId)) throw new LobbySettingsError("Unknown preset.");
  return { ...LOBBY_PRESETS[presetId] };
};

// Applies a host's change to the current settings. A change may name a preset
// (which replaces every setting) and/or individual settings (applied on top).
export const applyLobbySettingsPatch = (current, patch) => {
  if (!isObject(patch)) throw new LobbySettingsError("Settings must be an object.");
  const { preset, ...fields } = patch;
  let next = preset != null ? resolveLobbyPreset(preset) : { ...normalizeLobbySettings(current) };
  for (const [key, value] of Object.entries(fields)) {
    next[key] = readSetting(key, value);
  }
  return next;
};

// Stored settings are re-read through the same checks, falling back to the
// default preset for anything missing, so an old row can never break a lobby.
export const normalizeLobbySettings = (settings) => {
  const base = resolveLobbyPreset(DEFAULT_LOBBY_PRESET_ID);
  if (!isObject(settings)) return base;
  for (const key of LOBBY_SETTING_KEYS) {
    if (settings[key] === undefined) continue;
    try {
      base[key] = readSetting(key, settings[key]);
    } catch {
      // keep the default for a value this version no longer offers
    }
  }
  return base;
};

export const lobbySettingsEqual = (left, right) =>
  LOBBY_SETTING_KEYS.every((key) => left?.[key] === right?.[key]);

// Names one set of settings exactly. A guest's Ready carries the key of the
// settings they were looking at, so it can't count towards settings they
// never saw.
export const lobbySettingsKey = (settings) => {
  const effective = normalizeLobbySettings(settings);
  return LOBBY_SETTING_KEYS.map((key) => `${key}=${effective[key]}`).join(";");
};

export const matchLobbyPreset = (settings) =>
  LOBBY_PRESET_IDS.find((id) => lobbySettingsEqual(settings, LOBBY_PRESETS[id]))
  ?? LOBBY_CUSTOM_PRESET_ID;

// The preset a custom lobby is closest to, for "Custom · from Duel".
export const closestLobbyPreset = (settings) => {
  let best = DEFAULT_LOBBY_PRESET_ID;
  let bestScore = -1;
  for (const id of LOBBY_PRESET_IDS) {
    const score = LOBBY_SETTING_KEYS.filter((key) => settings?.[key] === LOBBY_PRESETS[id][key]).length;
    if (score > bestScore) {
      best = id;
      bestScore = score;
    }
  }
  return best;
};

// Older rooms stored only their effective rules. Infer a baseline once for
// those rooms, then keep the host's selected preset through individual edits.
export function readLobbyRulePreferences(settings, stored) {
  const basePreset = stored && Object.hasOwn(LOBBY_PRESETS, stored.basePreset)
    ? stored.basePreset : closestLobbyPreset(settings);
  return { basePreset };
}

export function changeLobbyRules(current, change) {
  const settings = applyLobbySettingsPatch(current.settings, change.settings);
  const previous = readLobbyRulePreferences(current.settings, current.rulePreferences);
  return { settings, rulePreferences: { basePreset: change.settings.preset ?? previous.basePreset } };
}

// Seat order for the game. Seat "0" moves first in placement and in the first
// main turn. `seats` are the lobby's seats in join order, host included.
export const orderLobbySeatsForGame = ({ seats, hostAccountId, firstPlayer, random = Math.random }) => {
  const host = seats.find((seat) => seat.accountId === hostAccountId);
  const guests = seats.filter((seat) => seat.accountId !== hostAccountId);
  if (!host) return [...seats];
  if (firstPlayer === "host") return [host, ...guests];
  if (firstPlayer === "guest") return [...guests, host];
  const pool = [...seats];
  for (let index = pool.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [pool[index], pool[swap]] = [pool[swap], pool[index]];
  }
  return pool;
};

export const buildLobbyGameSetupData = ({ settings, lobbyId }) => {
  const resolved = normalizeLobbySettings(settings);
  return {
    modeId: "duel",
    rulesetId: "duel",
    boardSourceId: resolved.board,
    rules: {
      victoryPointsToWin: resolved.victoryPoints,
      discardLimit: resolved.discardLimit,
      diceMode: resolved.dice,
    },
    gameSettings: { turnTimer: resolved.timer },
    matchKind: "lobby",
    lobbyId,
  };
};
