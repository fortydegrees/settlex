import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createGuestAccount } from "../accounts/createGuestAccount.js";
import { transferAccountProfile } from "../accounts/transferAccountProfile.js";

const url = process.env.MATCH_ALERT_POSTGRES_URL;
const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
const userIds = [];
let pool;

(url ? describe : describe.skip)("claiming a guest who is in a lobby", () => {
  beforeAll(() => { pool = new pg.Pool({ connectionString: url }); });
  afterAll(async () => {
    await pool.query("DELETE FROM auth_users WHERE id = ANY($1::text[])", [userIds]);
    await pool.end();
  });

  const createUser = async (label) => {
    const id = `${label}_${suffix}`;
    userIds.push(id);
    await pool.query("INSERT INTO auth_users (id,name,email) VALUES ($1,$1,$2)", [id, `${id}@example.invalid`]);
    return id;
  };

  it("moves the hosted lobby and the seat to the claimed account", async () => {
    const guestId = await createUser("guest");
    const claimedId = await createUser("claimed");
    await createGuestAccount({ pool, accountId: guestId, username: `Lob_${suffix}`, avatarEmoji: "🧪", avatarColor: "sky" });
    const lobbyId = `claim${suffix}`;
    await pool.query(
      "INSERT INTO lobbies (id, visibility, host_account_id, seat_count, settings_json) VALUES ($1, 'private', $2, 2, '{}'::jsonb)",
      [lobbyId, guestId]
    );
    await pool.query("INSERT INTO lobby_seats (lobby_id, account_id) VALUES ($1, $2)", [lobbyId, guestId]);

    await expect(transferAccountProfile({ pool, fromAccountId: guestId, toAccountId: claimedId }))
      .resolves.toMatchObject({ id: claimedId, status: "claimed" });

    const lobby = await pool.query("SELECT host_account_id FROM lobbies WHERE id = $1", [lobbyId]);
    const seats = await pool.query("SELECT account_id FROM lobby_seats WHERE lobby_id = $1", [lobbyId]);
    expect(lobby.rows).toEqual([{ host_account_id: claimedId }]);
    expect(seats.rows).toEqual([{ account_id: claimedId }]);
  });

  it("retries a taken player name without splitting the numbered guest's history", async () => {
    const guestId = await createUser("numbered");
    const claimedId = await createUser("newPlayer");
    const otherId = await createUser("existingPlayer");
    const taken = `Old_${suffix}`;
    const free = `New_${suffix}`;
    const defaults = { pool, avatarEmoji: "😀", avatarColor: "royal" };
    await createGuestAccount({ ...defaults, accountId: otherId, status: "claimed", username: taken });
    const { account } = await createGuestAccount({ ...defaults, accountId: guestId, usernameSource: "generated" });
    const result = await transferAccountProfile({
      pool, fromAccountId: guestId, toAccountId: claimedId,
      generateUsername: attempt => attempt === 0 ? taken.toLowerCase() : free,
    });
    expect(result.currentUsername).toBe(free);
    const history = await pool.query(
      "SELECT username FROM username_history WHERE account_id = $1 ORDER BY started_at", [claimedId]
    );
    expect(history.rows.map(row => row.username)).toEqual([account.currentUsername, free]);
  });
});
