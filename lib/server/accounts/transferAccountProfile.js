import { isNumberedGuestUsername } from "../../shared/guestUsername.js";
import { changeUsernameHistory } from "./changeUsernameHistory.js";
import { generatePlayerUsername } from "./generateGuestUsername.js";
import { withAvailableUsername } from "./withAvailableUsername.js";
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
  generateUsername = generatePlayerUsername,
} = {}) => {
  if (!fromAccountId || !toAccountId || fromAccountId === toAccountId) {
    return null;
  }

  // Move the profile, its seats and its name together. If a generated player
  // name collides, the transaction rolls back before the next attempt.
  const result = await withAvailableUsername({
    pool, usernameSource: "generated", generateUsername,
    run: async (client, candidate) => {
      const { rows } = await client.query(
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
      const account = rows[0] ?? null;
      if (!account || !isNumberedGuestUsername(account.currentUsername)) return { account };

      await changeUsernameHistory(client, toAccountId, candidate);
      await client.query("UPDATE accounts SET current_username = $1 WHERE id = $2", [candidate, toAccountId]);
      return { account: { ...account, currentUsername: candidate } };
    },
  });
  return result.account;
};
