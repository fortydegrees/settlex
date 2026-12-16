import { getPool } from "../db/getPool.js";

export async function getMatchIdForReplay(replayId, { pool = getPool() } = {}) {
  if (!replayId) return null;
  const { rows } = await pool.query(
    "SELECT am.bgio_match_id FROM archived_matches am WHERE am.replay_id = $1",
    [replayId]
  );
  return rows[0]?.bgio_match_id ?? null;
}
