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

export const formatTurns = (turns) => {
  if (turns == null) return null;
  if (turns === 0) return "Setup";
  return `${turns} turn${turns === 1 ? "" : "s"}`;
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

// Consecutive games that share a month, newest first.
export const groupGamesByMonth = (games) => {
  const groups = [];
  for (const game of games) {
    const label = formatMonthGroup(game.finishedAt);
    const last = groups.at(-1);
    if (last?.label === label) last.games.push(game);
    else groups.push({ label, games: [game] });
  }
  return groups;
};

export const profileHref = (username) => `/u/${encodeURIComponent(username)}`;

export const historyHref = (username, { page = 1, opponents = "all" } = {}) => {
  const params = new URLSearchParams();
  if (opponents !== "all") params.set("opponents", opponents);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return `${profileHref(username)}/games${query ? `?${query}` : ""}`;
};

export const replayHref = (game) => `/g/${encodeURIComponent(game.matchId)}`;
