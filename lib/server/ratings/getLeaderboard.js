import { buildLeaderboard, displayRating, formatRating, isProvisional, newPlayerRating } from "@settlehex/game-core";
import { getPool } from "../db/getPool.js";

const WINDOW_MS = 30 * 86_400_000;
const AROUND_COUNT = 7;
const EMPTY_TREND = { points: [], change: null };

// Ranking, trend and profile queries must see the same committed pair of changes,
// even if an archive arrives between the candidate lookup and the history lookup.
export async function readRatingSnapshot(pool, read) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY");
    const value = await read(client);
    await client.query("COMMIT");
    return value;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function getCandidates(client, accountId, at) {
  // The personal row is still available to an inactive player or a guest.
  // New accounts don't acquire a rating history until they play a rated game.
  const { rows } = await client.query(`
    WITH latest AS (
      SELECT DISTINCT ON (account_id) account_id, rating_after, deviation_after,
             volatility_after, rated_games_after, last_rated_at
      FROM rating_changes
      WHERE account_id IS NOT NULL AND last_rated_at <= $3
        AND (last_rated_at >= $2 OR account_id = $1)
      ORDER BY account_id, id DESC
    )
    SELECT a.id, a.current_username, a.avatar_emoji, a.avatar_color, a.status, latest.*
    FROM accounts a JOIN latest ON latest.account_id = a.id
    WHERE a.status = 'claimed' OR a.id = $1
    UNION ALL
    SELECT a.id, a.current_username, a.avatar_emoji, a.avatar_color, a.status,
           NULL, NULL, NULL, NULL, NULL, NULL
    FROM accounts a WHERE a.id = $1 AND NOT EXISTS (SELECT FROM latest WHERE account_id = a.id)
  `, [accountId, new Date(at - WINDOW_MS), new Date(at)]);
  return rows.map(row => ({
    accountId: row.id, claimed: row.status === "claimed", username: row.current_username,
    avatarEmoji: row.avatar_emoji, avatarColor: row.avatar_color,
    rating: row.rated_games_after ? {
      rating: row.rating_after, deviation: row.deviation_after, volatility: row.volatility_after,
      ratedGames: row.rated_games_after, lastRatedAt: row.last_rated_at.getTime(),
    } : newPlayerRating(),
  }));
}

async function getTrends(client, ids, at) {
  const trends = new Map();
  if (ids.length === 0) return trends;
  // id is application order. last_rated_at also stays monotonic for a delayed
  // archive, so the delta telescopes exactly to the two displayed ratings.
  const { rows } = await client.query(`
    SELECT account_id, last_rated_at, rating_before, rating_after
    FROM rating_changes WHERE account_id = ANY($1::text[])
      AND last_rated_at BETWEEN $2 AND $3
    ORDER BY account_id, id
  `, [ids, new Date(at - WINDOW_MS), new Date(at)]);
  for (const row of rows) {
    const time = row.last_rated_at.getTime();
    let trend = trends.get(row.account_id);
    if (!trend) {
      // The stored pre-game value establishes the baseline, including for a
      // player's very first rated game. No synthetic daily measurements.
      trend = { points: [{ at: time, rating: displayRating({ rating: row.rating_before }) }], change: 0 };
      trends.set(row.account_id, trend);
    }
    const rating = displayRating({ rating: row.rating_after });
    trend.points.push({ at: time, rating });
    trend.change = rating - trend.points[0].rating;
  }
  return trends;
}

function ratingSummary(candidate, rank, trend, at) {
  return {
    accountId: candidate.accountId, claimed: candidate.claimed,
    ratedGames: candidate.rating.ratedGames, rank, trend,
    label: formatRating(candidate.rating, at),
    provisional: isProvisional(candidate.rating, at),
    lastRatedAt: candidate.rating.lastRatedAt,
  };
}

async function readStandings(client, accountId, at) {
  const candidates = await getCandidates(client, accountId, at);
  return {
    candidates: new Map(candidates.map(player => [player.accountId, player])),
    ranked: buildLeaderboard(candidates, at),
  };
}

const pageSize = (value, fallback) => Number.isSafeInteger(value) && value > 0 ? value : fallback;

export async function getLeaderboard({
  pool = getPool(), at = Date.now(), viewerAccountId = null, limit = 10, settlingLimit = 5, view = "top",
} = {}) {
  return readRatingSnapshot(pool, async client => {
    const { candidates, ranked } = await readStandings(client, viewerAccountId, at);
    const index = viewerAccountId ? ranked.findIndex(row => row.accountId === viewerAccountId) : -1;
    const myRow = ranked[index];
    const viewer = candidates.get(viewerAccountId);
    const around = view === "around" && index >= 0;
    const start = around ? Math.max(0, Math.min(index - 3, ranked.length - AROUND_COUNT)) : 0;
    const rows = ranked.slice(start, start + (around ? AROUND_COUNT : pageSize(limit, 10)));
    const pinned = myRow && !rows.includes(myRow) ? myRow : null;
    const ids = new Set(rows.map(row => row.accountId));
    if (viewer) ids.add(viewer.accountId);
    const trends = await getTrends(client, [...ids], at);
    const enrich = row => {
      const { username, avatarEmoji, avatarColor } = candidates.get(row.accountId);
      return { ...row, username, avatarEmoji, avatarColor, trend: trends.get(row.accountId) ?? EMPTY_TREND };
    };
    const settling = ranked.length > 0 && ranked.length < 10 ? [...candidates.values()]
      .filter(p => p.claimed && p.rating.ratedGames > 0 && p.rating.lastRatedAt >= at - WINDOW_MS && isProvisional(p.rating, at))
      .sort((a, b) => b.rating.ratedGames - a.rating.ratedGames || a.accountId.localeCompare(b.accountId)) : [];
    return {
      rows: rows.map(enrich), total: ranked.length, yourPlace: pinned ? enrich(pinned) : null,
      view: around ? "around" : "top",
      viewerRating: viewer ? ratingSummary(viewer, myRow?.rank ?? null, trends.get(viewer.accountId) ?? EMPTY_TREND, at) : null,
      settlingTotal: settling.length,
      settlingRows: settling.slice(0, pageSize(settlingLimit, 5)).map(p => ({
        accountId: p.accountId, username: p.username, avatarEmoji: p.avatarEmoji, avatarColor: p.avatarColor,
        label: formatRating(p.rating, at), ratedGames: p.rating.ratedGames,
      })),
    };
  });
}

export async function getProfileRating(client, accountId, at) {
  const { candidates, ranked } = await readStandings(client, accountId, at);
  const subject = candidates.get(accountId);
  if (!subject) return null;
  const trends = await getTrends(client, [accountId], at);
  const summary = ratingSummary(subject, ranked.find(row => row.accountId === accountId)?.rank ?? null,
    trends.get(accountId) ?? EMPTY_TREND, at);
  const { rows } = await client.query(`
    SELECT rating_after, MAX(rating_after) OVER () AS peak
    FROM rating_changes WHERE account_id = $1 AND last_rated_at <= $2
    ORDER BY id DESC LIMIT 30
  `, [accountId, new Date(at)]);
  return {
    ...summary, peak: rows.length ? displayRating({ rating: rows[0].peak }) : null,
    history: rows.reverse().map(row => displayRating({ rating: row.rating_after })),
  };
}
