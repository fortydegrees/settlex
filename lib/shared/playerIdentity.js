import { isNumberedGuestUsername } from "./guestUsername.js";

const BOT_NAME_PREFIX_RE = /^\s*\[bot\]\s*/i;

export const DEFAULT_AVATAR_EMOJI = "😀";
export const LEGACY_GUEST_AVATAR_EMOJI = "👤";

// Numbered names are reserved for guests. Other players can pick the old face.
export const currentAvatarEmoji = (name, emoji) =>
  emoji === LEGACY_GUEST_AVATAR_EMOJI && isNumberedGuestUsername(name) ? DEFAULT_AVATAR_EMOJI : emoji;

// boardgame.io clears the name on leave but retains the previous seat's data.
export const isLiveSeatOccupied = (player) => Boolean(player?.name);

export function sanitizeDisplayName(name) {
  if (typeof name !== "string") return "";
  return name.replace(BOT_NAME_PREFIX_RE, "").trim();
}

const asPlayerId = (value) => {
  if (value == null) return null;
  return String(value);
};

const mergePlayerRecord = (primary = {}, fallback = {}) => {
  const mergedData = {
    ...(fallback?.data ?? {}),
    ...(primary?.data ?? {}),
  };

  return {
    ...fallback,
    ...primary,
    ...(Object.keys(mergedData).length > 0 ? { data: mergedData } : {}),
  };
};

export function mergePlayerMetadata(primaryPlayers = [], fallbackPlayers = []) {
  const mergedById = new Map();

  fallbackPlayers.forEach((player) => {
    const playerId = asPlayerId(player?.id);
    if (playerId == null) return;
    mergedById.set(playerId, mergePlayerRecord({}, player));
  });

  primaryPlayers.forEach((player) => {
    const playerId = asPlayerId(player?.id);
    if (playerId == null) return;
    const existing = mergedById.get(playerId) ?? {};
    mergedById.set(playerId, mergePlayerRecord(player, existing));
  });

  return [...mergedById.values()];
}
