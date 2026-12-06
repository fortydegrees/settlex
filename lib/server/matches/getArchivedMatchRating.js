import { getPool } from "../db/getPool.js";
import {
  displayRating,
  formatRating,
  isProvisional,
} from "@settlehex/game-core";

// Read the archive and its rating changes in one snapshot. A finished archive
// without changes is terminal, including matches played before ratings launched.
export async function getArchivedMatchRating(matchID, { pool = getPool() } = {}) {
  const { rows } = await pool.query(
    `SELECT am.summary_json->>'unratedReason' AS unrated_reason,
            rc.seat_id, rc.rating_before, rc.rating_after,
            rc.deviation_before, rc.deviation_after, rc.volatility_before, rc.volatility_after,
            rc.last_rated_at_before,
            rc.rated_games_after, rc.rated_at
       FROM archived_matches am
       LEFT JOIN rating_changes rc ON rc.archived_match_id = am.id
       WHERE am.bgio_match_id = $1
       ORDER BY rc.seat_id`,
    [matchID]
  );
  if (!rows.length) return null;
  if (rows[0].seat_id == null) {
    return { status: rows[0].unrated_reason === "aborted" ? "aborted" : "unrated" };
  }
  return {
    status: "rated",
    changes: rows.map((row) => {
      const at = new Date(row.rated_at).getTime();
      const after = {
        rating: row.rating_after,
        deviation: row.deviation_after,
        volatility: row.volatility_after,
        ratedGames: row.rated_games_after,
        lastRatedAt: at,
      };
      const before = {
        rating: row.rating_before,
        deviation: row.deviation_before,
        volatility: row.volatility_before,
        ratedGames: after.ratedGames - 1,
        lastRatedAt: row.last_rated_at_before?.getTime() ?? null,
      };
      const provisional = isProvisional(after, at);
      return {
        seatId: row.seat_id,
        change: displayRating(after) - displayRating({ rating: row.rating_before }),
        rating: formatRating(after, at),
        games: row.rated_games_after,
        provisional,
        settled: !provisional && isProvisional(before, at),
      };
    }),
  };
}
