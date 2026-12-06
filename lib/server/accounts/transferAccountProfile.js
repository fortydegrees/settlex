import { getPool } from "../db/getPool.js";

export async function guestClaimConflicts({ fromAccountId, toAccountId, pool = getPool() }) {
  const { rowCount } = await pool.query(
    "SELECT id FROM accounts WHERE id = ANY($1::text[])",
    [[fromAccountId, toAccountId]]
  );
  return rowCount === 2;
}

export const transferAccountProfile = async ({
  pool = getPool(),
  fromAccountId,
  toAccountId,
} = {}) => {
  if (!fromAccountId || !toAccountId || fromAccountId === toAccountId) {
    return null;
  }

  const { rows } = await pool.query(
    `
      WITH transferred AS (
        UPDATE accounts
        SET id = $2, status = 'claimed', claimed_at = COALESCE(claimed_at, NOW()), last_seen_at = NOW()
        WHERE id = $1 AND status = 'guest'
          AND NOT EXISTS (SELECT 1 FROM accounts WHERE id = $2)
        RETURNING *
      ), recorded AS (
        INSERT INTO claimed_guest_accounts (guest_account_id, account_id)
        SELECT $1, id FROM transferred
      )
      SELECT
        id,
        status,
        current_username AS "currentUsername",
        avatar_emoji AS "avatarEmoji",
        avatar_color AS "avatarColor"
      FROM transferred
    `,
    [fromAccountId, toAccountId]
  );

  return rows[0] ?? null;
};
