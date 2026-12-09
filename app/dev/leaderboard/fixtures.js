// Local review only. The public leaderboard reads archive-derived ratings.
const day = 24 * 60 * 60 * 1000;
const anchor = Date.UTC(2026, 11, 4);
const trends = [
  [1744, 1749, 1745, 1757, 1761, 1768],
  [1750, 1751, 1749, 1745, 1750, 1741],
  [1712, 1712, 1712, 1712, 1712, 1712],
  [],
  [1681, 1685, 1674, 1677, 1671, 1659],
  [1655, 1651, 1645, 1641, 1645, 1647],
];
const players = [
  ["HarbourFox", "🦊", "orange", 1768, 112],
  ["OreAndOrder", "🦉", "teal", 1741, 86],
  ["SheepishGrin", "🐑", "green", 1712, 64],
  ["BrickByBrick", "🧱", "red", 1688, 140],
  ["LongestRoadie", "🛣️", "purple", 1659, 58],
  ["PortOfCall", "⚓", "sky", 1647, 39],
  ["WoolGatherer", "🧶", "magenta", 1631, 77],
  ["SettleDown", "🏡", "green", 1618, 25],
  ["GrainExpectations", "🌾", "orange", 1597, 48],
  ["DiceyDealings", "🎲", "red", 1551, 33],
  ["TideAndTimber", "🌊", "teal", 1544, 61],
  ["KnightShift", "🐴", "magenta", 1538, 19],
  ["MerryWheatXC", "🤑", "sky", 1532, 47],
  ["CinderBlock", "🔥", "orange", 1529, 54],
  ["QuietHarbour", "🐚", "sky", 1517, 28],
  ["MossyMeadow", "🍀", "green", 1503, 40],
];
const noTrend = { points: [], change: null };

const allRows = players.map(([username, avatarEmoji, avatarColor, rating, ratedGames], index) => {
  const values = trends[index % trends.length];
  // Preserve the shape of the fixture movement when shifting its final rating.
  const points = values.map((value, point) => ({
    at: new Date(anchor - [30, 24, 19, 13, 6, 0][point] * day).toISOString(),
    rating: rating + value - values.at(-1),
  }));
  const change = points.length ? points.at(-1).rating - points[0].rating : null;
  return { accountId: username, username, avatarEmoji, avatarColor, rating, ratedGames, rank: index + 1, trend: { points, change } };
});

export const LEADERBOARD_PRESETS = ["populated", "inline", "sparse", "empty", "guest", "new", "inactive", "filter-failure"];

export function leaderboardFixture(preset, { limit, view, settlingLimit }) {
  const sparse = preset === "sparse";
  const signedOut = preset === "empty";
  const guest = preset === "guest";
  const fresh = preset === "new";
  const inactive = preset === "inactive";
  const empty = signedOut || guest || fresh;
  const me = allRows[preset === "inline" ? 3 : 12];
  const viewerAccountId = me.accountId;

  const ranked = empty ? [] : sparse ? allRows.slice(0, 3) : inactive
    ? allRows.filter(({ accountId }) => accountId !== viewerAccountId).map((row, index) => ({ ...row, rank: index + 1 }))
    : allRows;
  const rank = ranked.find(({ accountId }) => accountId === viewerAccountId)?.rank ?? null;
  const resolvedView = rank && view === "around" ? "around" : "top";
  const aroundStart = Math.max(0, Math.min(rank - 4, ranked.length - 7));
  const rows = resolvedView === "around" ? ranked.slice(aroundStart, aroundStart + 7) : ranked.slice(0, limit);
  const provisional = guest || fresh || sparse;
  const ratedGames = guest ? 2 : fresh ? 0 : sparse ? 6 : me.ratedGames;
  const label = guest ? "1500?" : fresh ? "1500?" : sparse ? "1548?" : String(me.rating);
  const viewerRating = signedOut ? null : {
    accountId: viewerAccountId,
    claimed: !guest,
    ratedGames,
    label,
    provisional,
    trend: empty || inactive ? noTrend : me.trend,
    rank,
  };
  const settling = sparse ? [
    { ...allRows[6], ratedGames: 8, label: "1602?" },
    { ...me, ratedGames, label },
    { ...allRows[7], ratedGames: 5, label: "1431?" },
    { ...allRows[5], ratedGames: 1, label: "1607?" },
    { ...allRows[8], ratedGames: 1, label: "1393?" },
  ] : [];
  return {
    rows, total: ranked.length, viewerRating, view: resolvedView,
    yourPlace: rank && resolvedView === "top" && rank > limit ? me : null,
    settlingRows: settling.slice(0, settlingLimit),
    settlingTotal: settling.length,
  };
}
