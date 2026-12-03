// Presentation decisions for profile and history rows. Dates are formatted in
// UTC so server and client agree.

const monthYear = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const dayMonth = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const dayMonthYear = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

// "Joined September 2026": the month is enough for a public page.
export const formatJoined = (createdAt) => `Joined ${monthYear.format(new Date(createdAt))}`;

export const formatMonthGroup = (value) => monthYear.format(new Date(value));

export const formatGameDate = (value, now = new Date()) => {
  const date = new Date(value);
  return date.getUTCFullYear() === now.getUTCFullYear() ? dayMonth.format(date) : dayMonthYear.format(date);
};

const RESULT_LABELS = { win: "Won", loss: "Lost" };
export const resultLabel = (result) => RESULT_LABELS[result] ?? "Ended";

const ENDING_LABELS = { resignation: "Resignation", disconnect: "Disconnect", timeout: "Timeout" };
// Winning on points is the normal ending and gets no label.
export const endingLabel = (ending) => ENDING_LABELS[ending] ?? null;

// `started` is false for a forfeit before both players were ready.
export const formatTurns = (turns, started = true) => {
  if (!started) return "Before the start";
  if (turns == null) return null;
  if (turns === 0) return "Setup";
  return `${turns} turn${turns === 1 ? "" : "s"}`;
};

// "34 min", "1 h 12 min". Null when the archive has no real play start.
export const formatDuration = (ms) => {
  if (ms == null) return null;
  const minutes = Math.max(1, Math.round(ms / 60_000));
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} h${rest ? ` ${rest} min` : ""}`;
};

// The profile's player first: "10–6".
export const formatScore = ({ player, opponent } = {}) =>
  player == null || opponent == null ? "—" : `${player}–${opponent}`;

export const scoreLabel = ({ player, opponent } = {}, result) =>
  player == null || opponent == null
    ? "Score unavailable"
    : `${resultLabel(result)} ${player} to ${opponent}`;

export const formatWinRate = (winRate) => (winRate == null ? "—" : `${winRate}%`);

export const formatGameCount = (count) => `${count} game${count === 1 ? "" : "s"}`;

export const formatSplit = ({ people, bots }) => {
  const parts = [];
  if (people.games > 0) parts.push(`${people.wins} of ${people.games} won against people`);
  if (bots.games > 0) parts.push(`${bots.wins} of ${bots.games} won against bots`);
  return parts.join(" · ");
};

export const formLabel = (form) =>
  form.length === 0
    ? "No finished games yet"
    : `Last ${form.length}, newest first: ${form.map((result) => resultLabel(result).toLowerCase()).join(", ")}`;

export const profileHref = (username) => `/u/${encodeURIComponent(username)}`;

export const historyHref = (username, { opponents = "all" } = {}) =>
  `${profileHref(username)}/games${opponents !== "all" ? `?opponents=${encodeURIComponent(opponents)}` : ""}`;

// The public games API, for the page after `cursor` (the last page's
// `nextCursor`), loaded in place.
export const historyApiHref = (username, { cursor, opponents = "all" } = {}) => {
  const params = new URLSearchParams();
  if (cursor) params.set("cursor", cursor);
  if (opponents !== "all") params.set("opponents", opponents);
  const query = params.toString();
  return `/api/profiles/${encodeURIComponent(username)}/games${query ? `?${query}` : ""}`;
};

// Appends a loaded page, skipping any game already shown (a retried request
// can return a page twice).
export const appendNewGames = (shown, loaded) => {
  const seen = new Set(shown.map((game) => game.archivedMatchId));
  return [...shown, ...loaded.filter((game) => !seen.has(game.archivedMatchId))];
};

// The row link's name: "Replay: won 10–6 against Juniper, 2 Dec".
export const replayLabel = (game, now = new Date()) => {
  const outcome = game.result ? `${resultLabel(game.result).toLowerCase()} ` : "";
  const score = formatScore(game.score);
  return `Replay: ${outcome}${score === "—" ? "" : `${score} `}against ${game.opponent?.name ?? "an unknown opponent"}, ${formatGameDate(game.finishedAt, now)}`;
};

export const replayHref = (game) => `/g/${encodeURIComponent(game.matchId)}`;
