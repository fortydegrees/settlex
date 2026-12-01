import { randomUUID } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createGuestAccount } from "../accounts/createGuestAccount.js";
import { updateGuestIdentity } from "../accounts/updateGuestIdentity.js";
import { runMigrations } from "../db/runMigrations.js";
import { getPool, resetPoolForTests } from "../db/getPool.js";
import { withMatchMutationLock } from "../matches/matchMutationLock.js";
import { archiveFinishedMatch } from "../../../server/archive/archiveFinishedMatch.js";

const url = process.env.MATCH_ALERT_POSTGRES_URL;
const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
const applicationName = `concurrency_${suffix}`;
const avatar = { avatarEmoji: "🧪", avatarColor: "sky" };
const userIds = [];
const archivedIds = [];
let pool;

(url ? describe : describe.skip)("server data integrity under concurrent requests", () => {
  beforeAll(() => { pool = new pg.Pool({ connectionString: url, application_name: applicationName }); });
  afterAll(async () => {
    await pool.query("DELETE FROM archived_matches WHERE bgio_match_id = ANY($1::text[])", [archivedIds]);
    await pool.query("DELETE FROM auth_users WHERE id = ANY($1::text[])", [userIds]);
    await pool.end();
  });

  async function createUser(label) {
    const id = `${label}_${suffix}`;
    userIds.push(id);
    await pool.query("INSERT INTO auth_users (id,name,email) VALUES ($1,$1,$2)", [id, `${id}@example.invalid`]);
    return id;
  }

  async function waitForBlockedQueries(count) {
    await vi.waitFor(async () => {
      const { rows } = await pool.query("SELECT count(*)::int AS n FROM pg_stat_activity WHERE application_name=$1 AND wait_event_type='Lock'", [applicationName]);
      expect(rows[0].n).toBeGreaterThanOrEqual(count);
    }, { timeout: 3000 });
  }

  it("keeps only the final username current after simultaneous renames", async () => {
    const accountId = await createUser("rename");
    await createGuestAccount({ pool, accountId, username: accountId, ...avatar });
    const blocker = await pool.connect();
    await blocker.query("BEGIN");
    await blocker.query("SELECT id FROM username_history WHERE account_id=$1 FOR UPDATE", [accountId]);
    const updates = Promise.allSettled(["first", "second"].map(label =>
      updateGuestIdentity({ pool, accountId, username: `${label}_${suffix}`, ...avatar })));
    try { await waitForBlockedQueries(2); }
    finally { await blocker.query("COMMIT"); blocker.release(); }
    expect((await updates).every(result => result.status === "fulfilled")).toBe(true);
    const { rows } = await pool.query("SELECT a.current_username, h.username FROM accounts a JOIN username_history h ON h.account_id=a.id WHERE a.id=$1 AND h.ended_at IS NULL", [accountId]);
    expect(rows).toEqual([{ current_username: rows[0].current_username, username: rows[0].current_username }]);
  });

  it("reports a concurrent username claim as a conflict", async () => {
    const winner = await createUser("winner");
    const loser = await createUser("loser");
    const blocker = await pool.connect();
    await blocker.query("BEGIN");
    await blocker.query("INSERT INTO accounts(id,status,current_username,avatar_emoji,avatar_color) VALUES($1,'guest',$1,'🧪','sky')", [winner]);
    const attempt = Promise.allSettled([createGuestAccount({ pool, accountId: loser, username: winner, ...avatar })]);
    try { await waitForBlockedQueries(1); }
    finally { await blocker.query("COMMIT"); blocker.release(); }
    expect((await attempt)[0]).toMatchObject({ status: "rejected", reason: { status: 409, code: "USERNAME_TAKEN" } });
  });

  it("archives a game even if a guest profile disappeared between join and finish", async () => {
    const accountId = await createUser("present");
    await createGuestAccount({ pool, accountId, username: accountId, ...avatar });
    const matchID = `archive_${suffix}`;
    archivedIds.push(matchID);
    const players = [accountId, `former_${suffix}`].map((id, seat) => ({
      id: seat, name: id, data: { participantType: "human", accountId: id },
    }));
    await archiveFinishedMatch({ pool, matchID,
      serverDb: { fetch: async () => ({ metadata: { players }, initialState: { G: {}, ctx: {} }, state: { ctx: { gameover: { winnerId: "1" } } } }) },
      convertNotation: async () => ({ status: "unavailable", errorCode: "unsupported-source" }),
    });
    const { rows } = await pool.query("SELECT p.seat_id,p.account_id,p.result,m.winner_seat_id,m.winner_account_id FROM archived_match_players p JOIN archived_matches m ON m.id=p.archived_match_id WHERE m.bgio_match_id=$1 ORDER BY p.seat_id", [matchID]);
    expect(rows).toEqual([
      { seat_id: "0", account_id: accountId, result: "loss", winner_seat_id: "1", winner_account_id: null },
      { seat_id: "1", account_id: null, result: "win", winner_seat_id: "1", winner_account_id: null },
    ]);
  });

  it("gives each of ten independent lock holders a connection for its account query", async () => {
    vi.stubEnv("DATABASE_URL", url);
    let start, stop, active = 0;
    const gate = new Promise(resolve => { start = resolve; });
    const release = new Promise(resolve => { stop = resolve; });
    let completed = 0;
    const ops = Promise.allSettled(Array.from({ length: 10 }, (_, i) =>
      withMatchMutationLock({ matchID: `${suffix}-${i}`, run: async () => {
        active++;
        await gate;
        await Promise.race([getPool().query("SELECT 1").then(() => { completed++; }), release]);
      } })));
    try {
      await vi.waitFor(() => expect(active).toBe(10));
      start();
      await vi.waitFor(() => expect(completed).toBe(10), { timeout: 1200 });
    } finally {
      start(); stop();
      await ops;
      await resetPoolForTests();
      vi.unstubAllEnvs();
    }
  });

  it("lets concurrent migration runners apply a pending file exactly once", async () => {
    const schema = `migration_${suffix}`;
    const directory = await mkdtemp(path.join(tmpdir(), "settlehex-concurrent-migrations-"));
    const isolated = new pg.Pool({ connectionString: url, options: `-c search_path=${schema}` });
    try {
      await pool.query(`CREATE SCHEMA ${schema}`);
      await writeFile(path.join(directory, "0001_example.sql"), "SELECT pg_sleep(0.15); CREATE TABLE example (id integer)");
      const runs = await Promise.allSettled([1, 2].map(() => runMigrations({ pool: isolated, migrationsDir: directory })));
      expect(runs.every(r => r.status === "fulfilled")).toBe(true);
      expect(runs.flatMap(r => r.value.appliedMigrations)).toEqual(["0001_example.sql"]);
    } finally {
      await isolated.end();
      await pool.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
      await rm(directory, { recursive: true, force: true });
    }
  });
});
