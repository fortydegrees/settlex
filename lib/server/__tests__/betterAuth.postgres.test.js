import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { archiveFinishedMatch } from "../../../server/archive/archiveFinishedMatch.js";

const connectionString = process.env.MATCH_ALERT_POSTGRES_URL?.trim();
const withPostgres = connectionString ? describe : describe.skip;
const origin = "http://localhost:3000";
const cookieHeader = (response) => response.headers.getSetCookie()
  .map((cookie) => cookie.split(";")[0]).join("; ");

withPostgres("production Better Auth with PostgreSQL persistence", () => {
  let auth, pool, resetPoolForTests, createGuestAccount, getCurrentPlayer;
  const userIds = [];
  const archivedIds = [];

  beforeAll(async () => {
    // Use the same explicit test database as the existing PostgreSQL suites.
    // Import only after binding the default pool used by the real link hook.
    vi.stubEnv("DATABASE_URL", connectionString);
    vi.stubEnv("BETTER_AUTH_URL", origin);
    vi.stubEnv("BETTER_AUTH_SECRET", "synthetic-postgres-qualification-secret-2026");
    ({ auth } = await import("../auth/betterAuth.js"));
    const database = await import("../db/getPool.js");
    pool = database.getPool();
    resetPoolForTests = database.resetPoolForTests;
    ({ createGuestAccount } = await import("../accounts/createGuestAccount.js"));
    ({ getCurrentPlayer } = await import("../players/getCurrentPlayer.js"));
  });

  afterAll(async () => {
    try {
      if (pool && archivedIds.length) await pool.query("DELETE FROM archived_matches WHERE id = ANY($1::uuid[])", [archivedIds]);
      if (pool && userIds.length) {
        await pool.query("DELETE FROM auth_users WHERE id = ANY($1::text[])", [userIds]);
      }
    } finally {
      await resetPoolForTests?.();
      vi.unstubAllEnvs();
    }
  });

  const request = (path, { body, cookie = "" } = {}) => auth.handler(new Request(`${origin}/api/auth/${path}`, {
    method: body ? "POST" : "GET",
    headers: { origin, "Content-Type": "application/json", cookie },
    ...(body ? { body: JSON.stringify(body) } : {}),
  }));

  const guest = async ({ numbered = false } = {}) => {
    const response = await request("sign-in/anonymous", { body: {} });
    expect(response.status).toBe(200);
    const { user } = await response.json();
    userIds.push(user.id);
    const { account } = await createGuestAccount({
      pool, accountId: user.id, avatarEmoji: "🧪", avatarColor: "sky",
      ...(numbered ? { usernameSource: "generated" } : { username: `Qual_${randomUUID().replaceAll("-", "").slice(0, 11)}` }),
    });
    return { user, username: account.currentUsername, cookie: cookieHeader(response) };
  };

  it("retires the guest number on signup and keeps both names on the same profile", async () => {
    const anonymous = await guest({ numbered: true });
    expect(anonymous.username).toMatch(/^Guest \d{4}$/);
    const signup = await request("sign-up/email", {
      cookie: anonymous.cookie,
      body: { name: anonymous.username, email: `numbered-${randomUUID()}@example.invalid`, password: "test-guest-signup-password" },
    });
    expect(signup.status).toBe(200);
    const { user } = await signup.json();
    userIds.push(user.id);
    const { account } = await getCurrentPlayer({ cookieHeader: cookieHeader(signup) });
    expect(account).toMatchObject({ status: "claimed", id: user.id, avatarEmoji: "🧪", avatarColor: "sky" });
    expect(account.currentUsername).toMatch(/^[A-Za-z0-9_]{1,16}$/);
    const history = await pool.query(
      "SELECT username, ended_at IS NULL AS active FROM username_history WHERE account_id = $1 ORDER BY active",
      [user.id]
    );
    expect(history.rows).toEqual([
      { username: anonymous.username, active: false },
      { username: account.currentUsername, active: true },
    ]);
  });

  it("persists guest profiles and isolates signed sessions across clients", async () => {
    const first = await guest();
    const second = await guest();
    expect(first.user.id).not.toBe(second.user.id);
    expect(first.user.isAnonymous).toBe(true);
    for (const client of [first, second]) {
      const current = await getCurrentPlayer({ cookieHeader: client.cookie });
      expect(current.user.id).toBe(client.user.id);
      expect(current.account).toMatchObject({ id: client.user.id, status: "guest", currentUsername: client.username });
      const stored = await pool.query('SELECT "userId" FROM auth_sessions WHERE "userId" = $1', [client.user.id]);
      expect(stored.rows).toEqual([{ userId: client.user.id }]);
    }
    expect(await getCurrentPlayer()).toBeNull();
    const tamperedCookie = first.cookie.replace(/(session_token=)[^;]+/, "$1invalid-signed-token");
    expect(await getCurrentPlayer({ cookieHeader: tamperedCookie })).toBeNull();
  });

  it("preserves a guest profile when the returning login already has its own profile", async () => {
    const anonymous = await guest();
    const email = `returning-${randomUUID()}@example.invalid`;
    const password = "synthetic-postgres-qualification-password";
    const signup = await request("sign-up/email", { body: { name: "Returning", email, password } });
    expect(signup.status).toBe(200);
    const { user } = await signup.json();
    userIds.push(user.id);
    const username = `Back_${randomUUID().replaceAll("-", "").slice(0, 11)}`;
    await createGuestAccount({ pool, accountId: user.id, status: "claimed", username, avatarEmoji: "😎", avatarColor: "sky" });
    const login = await request("sign-in/email", { cookie: anonymous.cookie, body: { email, password } });
    expect(login.status).toBe(409);
    expect((await login.json()).code).toBe("GUEST_PROFILE_CONFLICT");
    expect(cookieHeader(login)).not.toContain("session_token=");
    const existing = await request("sign-in/email", { body: { email, password } });
    expect((await getCurrentPlayer({ cookieHeader: cookieHeader(existing) })).account.currentUsername).toBe(username);
    expect((await getCurrentPlayer({ cookieHeader: anonymous.cookie })).account.currentUsername).toBe(anonymous.username);
  });

  it("links a real guest profile and history, authenticates email, and revokes only the logged-out session", async () => {
    const anonymous = await guest();
    const otherClient = await guest();
    const matchKey = randomUUID();
    const { rows: [{ id: archiveId }] } = await pool.query(
      `INSERT INTO archived_matches (bgio_match_id, replay_id, game_name, finished_at, winner_account_id, player_count)
       VALUES ($1, $1, 'settlehex', NOW(), $2, 2) RETURNING id`,
      [matchKey, anonymous.user.id]
    );
    archivedIds.push(archiveId);
    await pool.query(
      `INSERT INTO archived_match_players (archived_match_id, seat_id, participant_type, account_id, username_snapshot)
       VALUES ($1, '0', 'human', $2, $3)`,
      [archiveId, anonymous.user.id, anonymous.username]
    );
    const email = `qualification-${randomUUID()}@example.invalid`;
    const password = "synthetic-postgres-qualification-password";
    const signup = await request("sign-up/email", { cookie: anonymous.cookie, body: { name: "Qualification", email, password } });
    expect(signup.status).toBe(200);
    const { user } = await signup.json();
    userIds.push(user.id);
    expect(user.id).not.toBe(anonymous.user.id);
    expect(user.isAnonymous).toBe(false);
    const signupCookie = cookieHeader(signup);
    const linked = await getCurrentPlayer({ cookieHeader: signupCookie });
    expect(linked.account).toMatchObject({ id: user.id, status: "claimed", currentUsername: anonymous.username });
    const history = await pool.query("SELECT account_id FROM username_history WHERE username = $1", [anonymous.username]);
    expect(history.rows).toEqual([{ account_id: user.id }]);
    const { rows: archived } = await pool.query(
      `SELECT m.winner_account_id, p.account_id, p.username_snapshot FROM archived_matches m
       JOIN archived_match_players p ON p.archived_match_id = m.id WHERE m.id = $1`,
      [archiveId]
    );
    expect(archived).toEqual([{
      winner_account_id: user.id, account_id: user.id, username_snapshot: anonymous.username,
    }]);
    // A live game's metadata still has the anonymous ID assigned at join.
    const inProgress = await archiveFinishedMatch({
      pool,
      matchID: randomUUID(),
      serverDb: { fetch: async () => ({
        metadata: { players: {
          "0": { id: 0, name: anonymous.username, data: { accountId: anonymous.user.id } },
          "1": { id: 1, name: otherClient.username, data: { accountId: otherClient.user.id } },
        } },
        initialState: { G: {}, ctx: {} },
        state: { G: {}, ctx: { gameover: { winnerId: "0" } } },
      }) },
      convertNotation: async () => ({ status: "unavailable", errorCode: "test" }),
    });
    archivedIds.push(inProgress.archivedMatchId);
    const ownership = await pool.query(
      `SELECT m.winner_account_id, p.account_id FROM archived_matches m
       JOIN archived_match_players p ON p.archived_match_id = m.id WHERE m.id = $1 ORDER BY p.seat_id`,
      [inProgress.archivedMatchId]
    );
    expect(ownership.rows).toEqual([
      { winner_account_id: user.id, account_id: user.id },
      { winner_account_id: user.id, account_id: otherClient.user.id },
    ]);
    expect(await getCurrentPlayer({ cookieHeader: anonymous.cookie })).toBeNull();
    expect((await request("sign-in/email", { body: { email, password: "incorrect-synthetic-password" } })).status).toBe(401);
    const login = await request("sign-in/email", { body: { email, password } });
    expect(login.status).toBe(200);
    const cookie = cookieHeader(login);
    expect((await getCurrentPlayer({ cookieHeader: cookie })).account.id).toBe(user.id);
    expect((await request("sign-out", { cookie, body: {} })).status).toBe(200);
    expect(await getCurrentPlayer({ cookieHeader: cookie })).toBeNull();
    expect((await getCurrentPlayer({ cookieHeader: signupCookie })).account.id).toBe(user.id);
    expect((await getCurrentPlayer({ cookieHeader: otherClient.cookie })).account.id).toBe(otherClient.user.id);
  });
});
