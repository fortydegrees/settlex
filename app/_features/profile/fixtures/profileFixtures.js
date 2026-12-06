// Fictional players for stories and dev previews.
export const fixtureAccount = {
  id: "acct_harbour_fox",
  currentUsername: "HarbourFox",
  avatarEmoji: "🦊",
  avatarColor: "teal",
  createdAt: "2026-09-04T12:00:00.000Z",
};

const people = {
  juniper: { kind: "human", name: "Juniper", username: "Juniper", avatarEmoji: "🐢", avatarColor: "purple" },
  ottoline: { kind: "human", name: "Ottoline", username: "Ottoline", avatarEmoji: "🦉", avatarColor: "gold" },
  pike: { kind: "human", name: "Pike", username: "Pike", avatarEmoji: "🐙", avatarColor: "red" },
  wren: { kind: "human", name: "Wren", username: "Wren", avatarEmoji: "🐦", avatarColor: "sky" },
  // A guest is named but has no public profile to link to.
  tidewater: { kind: "human", name: "Tidewater", username: null, avatarEmoji: "🌊", avatarColor: "teal" },
  harbour: { kind: "bot", name: "Harbour", username: null, avatarEmoji: null, avatarColor: null },
};

// Minutes of play; null for games archived before play start was recorded.
const rows = [
  ["win", people.juniper, 10, 6, 31, "points", "2026-12-02T19:10:00Z", 34],
  ["win", people.harbour, 10, 4, 24, "points", "2026-12-02T12:40:00Z", 18],
  ["loss", people.ottoline, 7, 10, 38, "points", "2026-12-01T21:05:00Z", 47],
  ["win", people.tidewater, 6, 8, 19, "resignation", "2026-11-28T18:30:00Z", 26],
  ["loss", people.juniper, 9, 10, 44, "points", "2026-11-27T20:00:00Z", 72],
  ["win", people.harbour, 10, 7, 29, "points", "2026-11-25T17:45:00Z", 21],
  ["win", people.wren, 10, 5, 27, "points", "2026-11-22T16:20:00Z", null],
  ["loss", people.ottoline, 5, 7, 16, "timeout", "2026-11-20T22:10:00Z", null],
  ["win", people.pike, 3, 2, 0, "disconnect", "2026-11-18T19:00:00Z", null],
  ["win", people.wren, 10, 8, 41, "points", "2026-10-30T18:00:00Z", null],
];

export const fixtureGames = rows.map(([result, opponent, player, other, turns, ending, finishedAt, minutes], index) => ({
  archivedMatchId: `archived-fixture-${index}`,
  replayId: `replay-fixture-${index}`,
  matchId: `settlehex-fixture-${index}`,
  finishedAt: new Date(finishedAt).toISOString(),
  result,
  ratingChange: opponent.kind === "bot" || [3, 8].includes(index) ? null : result === "win" ? 14 : -11,
  opponent,
  score: { player, opponent: other },
  turns,
  durationMs: minutes == null ? null : minutes * 60_000,
  ending,
}));

export const fixtureSummary = {
  totalGames: 37,
  wins: 21,
  losses: 16,
  winRate: 57,
  people: { games: 24, wins: 13 },
  bots: { games: 13, wins: 8 },
};

export const emptySummary = {
  totalGames: 0, wins: 0, losses: 0, winRate: null, people: { games: 0, wins: 0 }, bots: { games: 0, wins: 0 },
};

export const fixtureProfile = {
  account: fixtureAccount,
  summary: fixtureSummary,
  rating: {
    ratedGames: 18, label: "1574", provisional: false, rank: 8, peak: 1607,
    trend: { change: 38 },
    history: [1607, 1529, 1484, 1536, 1509, 1542, 1517, 1542, 1566, 1545, 1524, 1544, 1564, 1582, 1562, 1541, 1560, 1574],
  },
  ratingRecords: {
    rated: { wins: 10, losses: 8 }, bots: { wins: 8, losses: 5 }, lobby: { wins: 3, losses: 3 },
  },
  recentForm: fixtureGames.map((game) => game.result),
  recentGames: fixtureGames.slice(0, 5),
};

export const newPlayerProfile = {
  account: { ...fixtureAccount, currentUsername: "Saguaro", avatarEmoji: "🌵", avatarColor: "green", createdAt: "2026-12-03T09:00:00.000Z" },
  summary: emptySummary,
  rating: { ratedGames: 0, label: "1500?", provisional: true, rank: null, peak: null, trend: { change: null }, history: [] },
  ratingRecords: {
    rated: { wins: 0, losses: 0 }, bots: { wins: 0, losses: 0 }, lobby: { wins: 0, losses: 0 },
  },
  recentForm: [],
  recentGames: [],
};

export const fixtureHistory = {
  account: fixtureAccount,
  summary: fixtureSummary,
  opponents: "all",
  pageSize: 20,
  total: 37,
  games: fixtureGames,
  hasMore: true,
  nextCursor: "fixture-cursor",
};

// Fixed "now" so story dates don't drift with the calendar.
export const FIXTURE_NOW = new Date("2026-12-03T12:00:00Z");
