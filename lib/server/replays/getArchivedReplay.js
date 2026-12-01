import { getPool } from "../db/getPool.js";
import { getArchivedMatchByMatchId } from "../matches/getArchivedMatchByMatchId.js";

export async function getMatchIdForReplay(replayId, { pool = getPool() } = {}) {
  if (!replayId) return null;
  const { rows } = await pool.query(
    "SELECT am.bgio_match_id FROM archived_matches am WHERE am.replay_id = $1",
    [replayId]
  );
  return rows[0]?.bgio_match_id ?? null;
}

export async function getArchivedReplay(replayId, { pool = getPool() } = {}) {
  const matchID = await getMatchIdForReplay(replayId, { pool });
  return matchID ? getArchivedMatchByMatchId(matchID, { pool }) : null;
}
