import { randomUUID } from "node:crypto";
import { withAvailableUsername } from "./withAvailableUsername.js";
import { getPool } from "../db/getPool.js";
import { generateGuestUsername, generatePlayerUsername } from "./generateGuestUsername.js";
import { normalizeAvatarValue } from "./normalizeUsername.js";

export const createGuestAccount = async ({
  pool = getPool(),
  accountId,
  status = "guest",
  username,
  usernameSource,
  generateUsername,
  maxGeneratedUsernameAttempts,
  avatarEmoji,
  avatarColor,
} = {}) => {
  if (!accountId) {
    throw Object.assign(new Error("A Better Auth user is required"), {
      code: "ACCOUNT_REQUIRED",
      status: 401,
    });
  }

  const normalizedStatus = status === "claimed" ? "claimed" : "guest";
  const normalizedAvatarEmoji = normalizeAvatarValue(avatarEmoji, "Avatar emoji");
  const normalizedAvatarColor = normalizeAvatarValue(avatarColor, "Avatar color");
  return withAvailableUsername({
    pool, username, usernameSource, maxGeneratedUsernameAttempts,
    allowGuestNumber: normalizedStatus === "guest",
    generateUsername: generateUsername ?? (normalizedStatus === "guest" ? generateGuestUsername : generatePlayerUsername),
    run: async (client, candidate) => {
      const duplicateUsername = await client.query(
        "SELECT id FROM accounts WHERE lower(current_username)=lower($1) LIMIT 1",
        [candidate]
      );
      if (duplicateUsername.rows.length) return null;

      const createdAccount = await client.query(
        `
          INSERT INTO accounts (
            id,
            status,
            current_username,
            avatar_emoji,
            avatar_color
          )
          VALUES ($1, $2, $3, $4, $5)
          RETURNING
            id,
            status,
            current_username AS "currentUsername",
            avatar_emoji AS "avatarEmoji",
            avatar_color AS "avatarColor",
            created_at AS "createdAt",
            claimed_at AS "claimedAt",
            last_seen_at AS "lastSeenAt",
            username_changed_at AS "usernameChangedAt"
        `,
        [
          accountId,
          normalizedStatus,
          candidate,
          normalizedAvatarEmoji,
          normalizedAvatarColor,
        ]
      );

      await client.query(
        `
          INSERT INTO username_history (
            id,
            account_id,
            username
          )
          VALUES ($1, $2, $3)
        `,
        [randomUUID(), accountId, candidate]
      );

      return { account: createdAccount.rows[0] };
    },
  });
};
