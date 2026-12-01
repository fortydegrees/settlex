import { setTimeout as delay } from "node:timers/promises";
import { AsyncLocalStorage } from "node:async_hooks";
import { getMatchLockPool } from "../db/getPool.js";

// Keep the deployed lock namespace so mixed-version servers serialize the same match.
const currentTransaction = new AsyncLocalStorage();
const lockKeyForMatch = (matchID) => `settlex:match-mutation:${matchID}`;

export const withMatchMutationLock = async ({
  pool = getMatchLockPool(),
  matchID,
  run,
} = {}) => {
  if (!matchID) throw new Error("matchID is required");
  if (typeof run !== "function") throw new Error("run is required");

  const current = currentTransaction.getStore();
  if (current?.pool === pool && current.active) {
    // Queue selection may take a second, per-match lock. Keep both locks until
    // the outer operation commits, without consuming another lock connection.
    await current.client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [lockKeyForMatch(matchID)]);
    return run();
  }

  for (;;) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const { rows } = await client.query(
        "SELECT pg_try_advisory_xact_lock(hashtextextended($1, 0)) AS acquired",
        [lockKeyForMatch(matchID)]
      );
      if (rows[0].acquired) {
        const transaction = { pool, client, active: true };
        try {
          const result = await currentTransaction.run(transaction, run);
          await client.query("COMMIT");
          return result;
        } finally {
          transaction.active = false;
        }
      }
      await client.query("ROLLBACK");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
    // A blocked waiter must not reserve a pool connection: the holder may need
    // one for nested match locks, cancellation reads, or alert mutations. The
    // successful transaction still owns the cross-process lock until completion.
    await delay(25);
  }
};
