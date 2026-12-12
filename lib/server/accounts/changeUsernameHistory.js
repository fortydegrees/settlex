import { randomUUID } from "node:crypto";

// Called inside the account transaction, with the account row already locked.
export async function changeUsernameHistory(client, accountId, username) {
  await client.query(
    "UPDATE username_history SET ended_at = NOW() WHERE account_id = $1 AND ended_at IS NULL",
    [accountId]
  );
  await client.query(
    "INSERT INTO username_history (id, account_id, username) VALUES ($1, $2, $3)",
    [randomUUID(), accountId, username]
  );
}
