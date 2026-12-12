import { isGeneratedUsernameSource, isNumberedGuestUsername } from "../../shared/guestUsername.js";
import { normalizeUsername } from "./normalizeUsername.js";

const usernameConstraints = new Set([
  "accounts_current_username_key",
  "username_history_open_username_unique_idx",
]);

// Each candidate gets its own transaction because a concurrent unique constraint
// violation aborts the transaction, even if the availability check had passed.
export async function withAvailableUsername({
  pool, username, usernameSource, generateUsername, maxGeneratedUsernameAttempts = 8,
  allowGuestNumber = false, run,
}) {
  const generated = isGeneratedUsernameSource(usernameSource);
  const attempts = generated ? maxGeneratedUsernameAttempts : 1;
  const client = await pool.connect();
  try {
    for (let attempt = 0; attempt < attempts; attempt++) {
      const next = generated && (attempt > 0 || typeof username !== "string" || !username.trim())
        ? generateUsername(attempt)
        : username;
      // The space is reserved for server-issued guest numbers. User-chosen
      // names still pass through the ordinary profile editor's rules.
      const candidate = generated && allowGuestNumber && isNumberedGuestUsername(next)
        ? next : normalizeUsername(next);
      await client.query("BEGIN");
      try {
        const result = await run(client, candidate);
        if (result) {
          await client.query("COMMIT");
          return result;
        }
        await client.query("ROLLBACK");
      } catch (error) {
        await client.query("ROLLBACK");
        if (error.code !== "23505" || !usernameConstraints.has(error.constraint)) throw error;
      }
    }
    throw Object.assign(new Error("That username is already taken"), {
      code: "USERNAME_TAKEN", status: 409,
    });
  } finally {
    client.release();
  }
}
