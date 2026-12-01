// The lobby and announcement APIs support room IDs up to 256 characters.
// The live socket protocol uses the same alphabet with a smaller packet limit.
export const isMatchId = (value, maxLength = 256) =>
  typeof value === "string" && value.length <= maxLength && /^[A-Za-z0-9_-]+$/.test(value);
