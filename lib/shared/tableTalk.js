export const MAX_TABLE_TALK_LENGTH = 160;

// Public speech is a short, single-line message in both the game and portable replays.
export function normalizeTableTalk(value) {
  if (typeof value !== "string") return "";
  const text = value.replace(/[\p{Cc}\s]+/gu, " ").trim();
  return text.slice(0, MAX_TABLE_TALK_LENGTH).replace(/[\uD800-\uDBFF]$/u, "").trimEnd();
}
