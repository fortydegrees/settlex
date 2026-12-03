// Deterministic sample records for the page-kit demo and stories. Names and
// numbers are invented fixtures, not real accounts or archives.

const OPPONENTS = [
  { name: "HarbourFox", emoji: "🦊", colourId: "orange" },
  { name: "Wheatley", emoji: "🌾", colourId: "gold" },
  { name: "Easy bot", emoji: "🤖", colourId: "sky", bot: true },
  { name: "QuarryQueen", emoji: "👑", colourId: "magenta" },
  { name: "Longest_Road_Enjoyer_2026", emoji: "🛤️", colourId: "green" },
  { name: "Medium bot", emoji: "🤖", colourId: "royal", bot: true },
  { name: "SheepForWood", emoji: "🐑", colourId: "white" },
  { name: "Brickwall", emoji: "🧱", colourId: "red" },
];

const MODES = ["Ranked", "Casual", "Bot", "Friend"];
const DAY = 24 * 60 * 60 * 1000;
const START = Date.UTC(2026, 11, 2, 19, 40);

export const HISTORY_TOTAL = 134;

export function makeHistoryRows(count, offset = 0) {
  return Array.from({ length: count }, (_, index) => {
    const n = offset + index;
    const opponent = OPPONENTS[(n * 5) % OPPONENTS.length];
    const won = (n * 7) % 3 !== 0;
    const mine = won ? 10 : 5 + ((n * 3) % 5);
    const theirs = won ? 4 + ((n * 2) % 6) : 10;
    return {
      id: `m-${1000 - n}`,
      opponent,
      result: won ? "win" : "loss",
      score: `${mine}–${theirs}`,
      mode: opponent.bot ? "Bot" : MODES[n % 2 === 0 ? 0 : (n % 4)],
      minutes: 14 + ((n * 11) % 23),
      finishedAt: new Date(START - n * 0.7 * DAY - (n % 5) * 3600000).toISOString(),
    };
  });
}

export const LEADERBOARD_ROWS = [
  { id: "player-1", rank: 1, player: OPPONENTS[3], rating: 1842, wins: 88, losses: 31 },
  { id: "player-2", rank: 2, player: OPPONENTS[0], rating: 1796, wins: 120, losses: 64 },
  { id: "player-3", rank: 3, player: OPPONENTS[7], rating: 1754, wins: 61, losses: 29 },
  { id: "player-4", rank: 4, player: OPPONENTS[4], rating: 1702, wins: 203, losses: 151 },
  { id: "player-5", rank: 5, player: { name: "BoldTraderYM", emoji: "😉", colourId: "teal" }, rating: 1688, wins: 47, losses: 30 },
  { id: "player-6", rank: 6, player: OPPONENTS[1], rating: 1650, wins: 39, losses: 25 },
  { id: "player-7", rank: 7, player: OPPONENTS[6], rating: 1611, wins: 55, losses: 48 },
  { id: "player-8", rank: 8, player: { name: "Ore Wellington", emoji: "⛏️", colourId: "purple" }, rating: 1597, wins: 22, losses: 13 },
];

export const LEADERBOARD_YOU = "player-5";

export const LOBBY_ROWS = [
  { id: "l-1", host: OPPONENTS[0], mode: "Ranked", rules: "Standard · 10 points", timer: "60s turns", waiting: "2 min" },
  { id: "l-2", host: OPPONENTS[4], mode: "Casual", rules: "Friendly robber · 12 points", timer: "No timer", waiting: "Just now" },
  { id: "l-3", host: OPPONENTS[6], mode: "Casual", rules: "Standard · 10 points", timer: "90s turns", waiting: "5 min" },
  { id: "l-4", host: OPPONENTS[1], mode: "Ranked", rules: "Standard · 10 points", timer: "60s turns", waiting: "8 min" },
];

const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
export const formatShortDate = (iso) => dateFormat.format(new Date(iso));
