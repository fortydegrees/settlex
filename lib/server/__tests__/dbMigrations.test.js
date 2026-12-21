import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, "..", "..", "..");
const dbRoot = path.join(repoRoot, "lib", "server", "db");
const sqlRoot = path.join(dbRoot, "sql");
const migrationsModulePath = path.join(dbRoot, "runMigrations.js");

const readRepoFile = (...segments) =>
  fs.readFileSync(path.join(repoRoot, ...segments), "utf8");

const tempDirs = [];

afterEach(() => {
  vi.resetModules();
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop(), { recursive: true, force: true });
  }
});

const createTempMigrationsDir = (files) => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "settlehex-migrations-"));
  tempDirs.push(tempDir);
  Object.entries(files).forEach(([name, contents]) => {
    fs.writeFileSync(path.join(tempDir, name), contents);
  });
  return tempDir;
};

const createFakePool = ({ existingRows = [] } = {}) => {
  const executed = [];
  const fakeClient = {
    query: vi.fn(async (sql, params) => {
      executed.push({ sql: String(sql), params });
      if (/select filename from settlehex_migrations/i.test(String(sql))) {
        return { rows: existingRows };
      }
      return { rows: [] };
    }),
    release: vi.fn(),
  };

  return {
    executed,
    fakePool: {
      connect: vi.fn(async () => fakeClient),
    },
    fakeClient,
  };
};

describe("db migrations", () => {
  it("declares postgres scripts and env docs for local development", () => {
    const packageJson = readRepoFile("package.json");
    const envExamplePath = path.join(repoRoot, ".env.example");
    const migrateScriptPath = path.join(repoRoot, "scripts", "db", "migrate.mjs");

    expect(packageJson).toContain('"pg"');
    expect(packageJson).toContain('"db:migrate"');
    expect(packageJson).toContain('"db:migrate:test"');
    expect(packageJson).toContain("postgres://settlehex:settlehex@localhost:55432/settlehex");
    expect(packageJson).toContain(
      "postgres://settlehex:settlehex@localhost:55432/settlehex_test"
    );
    expect(fs.existsSync(envExamplePath)).toBe(true);
    expect(fs.existsSync(migrateScriptPath)).toBe(true);

    const envExample = readRepoFile(".env.example");
    expect(envExample).toContain("DATABASE_URL=");
  });

  it("ships SQL migrations for Better Auth, game profiles, archived matches, and archived chat", () => {
    const firstMigrationPath = path.join(sqlRoot, "0001_accounts_archive.sql");
    const thirdMigrationPath = path.join(sqlRoot, "0003_archived_match_chat.sql");
    const fourthMigrationPath = path.join(sqlRoot, "0004_better_auth_legacy_profile_reset.sql");
    const fifthMigrationPath = path.join(
      sqlRoot,
      "0005_archived_board_provenance.sql"
    );

    expect(fs.existsSync(firstMigrationPath)).toBe(true);
    expect(fs.existsSync(thirdMigrationPath)).toBe(true);
    expect(fs.existsSync(fourthMigrationPath)).toBe(true);
    expect(fs.existsSync(fifthMigrationPath)).toBe(true);

    const firstMigration = fs.readFileSync(firstMigrationPath, "utf8").toLowerCase();
    const thirdMigration = fs.readFileSync(thirdMigrationPath, "utf8").toLowerCase();
    const fourthMigration = fs.readFileSync(fourthMigrationPath, "utf8").toLowerCase();
    const fifthMigration = fs.readFileSync(fifthMigrationPath, "utf8").toLowerCase();

    expect(firstMigration).toContain("create table if not exists settlehex_migrations");
    expect(firstMigration).toContain("create table if not exists auth_users");
    expect(firstMigration).toContain("create table if not exists auth_sessions");
    expect(firstMigration).toContain("create table if not exists auth_accounts");
    expect(firstMigration).toContain("create table if not exists auth_verifications");
    expect(firstMigration).toContain("create table if not exists accounts");
    expect(firstMigration).toContain("references auth_users(id) on delete cascade");
    expect(firstMigration).toContain("create table if not exists archived_matches");
    expect(firstMigration).not.toContain("create table if not exists guest_sessions");
    expect(firstMigration).not.toContain("create table if not exists account_emails");
    expect(firstMigration).not.toContain("create table if not exists auth_identities");
    expect(thirdMigration).toContain(
      "create table if not exists archived_match_chat_messages"
    );
    expect(fourthMigration).toContain("create table if not exists auth_users");
    expect(fourthMigration).toContain("drop table if exists guest_sessions");
    expect(fourthMigration).toContain("drop table if exists accounts cascade");
    expect(fourthMigration).toContain("information_schema.columns");
    expect(fourthMigration).toContain("account_id_type = 'uuid'");
    expect(fifthMigration).toContain("add column if not exists board_source_id text");
    expect(fifthMigration).toContain(
      "add column if not exists board_provenance_json jsonb"
    );
  });

  it("ships the match-alert migration", () => {
    const sql = readRepoFile("lib/server/db/sql/0005_match_alerts.sql").toLowerCase();
    const reservationSql = readRepoFile(
      "lib/server/db/sql/0006_match_alert_pause_reservations.sql"
    ).toLowerCase();
    const leaseSql = readRepoFile(
      "lib/server/db/sql/0007_match_alert_pause_reservation_leases.sql"
    ).toLowerCase();
    expect(sql).toContain("create table if not exists match_alert_preferences");
    expect(sql).toContain("create table if not exists match_alert_subscriptions");
    expect(sql).toContain("create table if not exists match_alert_events");
    expect(sql).toContain("paused_match_id");
    expect(sql).toContain("unique (endpoint)");
    expect(reservationSql).toContain("add column if not exists pause_reservation_id");
    expect(leaseSql).toContain("add column if not exists pause_reservation_count");
    expect(leaseSql).toContain("pause_reservation_previous_reason");
  });

  it("lets a claimed guest keep their lobbies and seats", () => {
    // Claiming a guest renames accounts.id, so every reference must follow it.
    const sql = readRepoFile("lib/server/db/sql/0010_lobbies.sql").toLowerCase().replace(/\s+/g, " ");
    expect(sql).toContain("host_account_id text not null references accounts(id) on delete cascade on update cascade");
    expect(sql).toContain("account_id text not null references accounts(id) on delete cascade on update cascade");
  });

  it("ships the public matchmaking cancellation tombstone migration", () => {
    const sql = readRepoFile(
      "lib/server/db/sql/0008_public_matchmaking_cancellations.sql"
    ).toLowerCase();

    expect(sql).toContain(
      "create table if not exists public_matchmaking_cancellations"
    );
    expect(sql).toContain("primary key (account_id, mode_id, request_id)");
    expect(sql).toContain("references accounts(id) on delete cascade");
  });

  it("applies the Better Auth repair migration when old account migrations are already recorded", async () => {
    expect(fs.existsSync(migrationsModulePath)).toBe(true);
    const { runMigrations } = await import(pathToFileURL(migrationsModulePath).href);
    const { executed, fakePool } = createFakePool({
      existingRows: [
        { filename: "0001_accounts_archive.sql" },
        { filename: "0002_magic_links.sql" },
        { filename: "0003_archived_match_chat.sql" },
      ],
    });

    const result = await runMigrations({ pool: fakePool, migrationsDir: sqlRoot });

    expect(result.appliedMigrations).toEqual([
      "0004_better_auth_legacy_profile_reset.sql",
      "0005_archived_board_provenance.sql",
      "0005_match_alerts.sql",
      "0006_match_alert_pause_reservations.sql",
      "0007_match_alert_pause_reservation_leases.sql",
      "0008_public_matchmaking_cancellations.sql",
      "0009_archived_match_notation.sql",
      "0010_lobbies.sql",
      "0011_profile_history_indexes.sql",
      "0012_archived_match_analysis.sql",
      "0013_claimed_guest_accounts.sql",
      "0014_duel_ratings.sql",
      "0015_lobby_chat.sql",
      "0016_lobby_guest_pages.sql",
      "0017_lobby_rule_preferences_and_reconnect.sql",
      "0018_lobby_kicks.sql",
      "0019_lobby_seat_edit_version.sql",
      "0019_private_lobby_rematches.sql",
      "0020_sign_in_email_limits.sql",
      "0021_replay_chat_turn.sql",
    ]);
    expect(
      executed.some(({ params }) =>
        params?.includes("0004_better_auth_legacy_profile_reset.sql")
      )
    ).toBe(true);
    expect(
      executed.some(({ params }) =>
        params?.includes("0005_archived_board_provenance.sql")
      )
    ).toBe(true);
  });

  it("applies pending migrations in filename order and records each one", async () => {
    expect(fs.existsSync(migrationsModulePath)).toBe(true);
    const { runMigrations } = await import(pathToFileURL(migrationsModulePath).href);

    const migrationsDir = createTempMigrationsDir({
      "0002_second.sql": "select 2;",
      "0001_first.sql": "select 1;",
    });
    const { executed, fakePool, fakeClient } = createFakePool();

    const result = await runMigrations({ pool: fakePool, migrationsDir });

    expect(fakePool.connect).toHaveBeenCalledTimes(1);
    expect(fakeClient.release).toHaveBeenCalledTimes(1);
    expect(result.appliedMigrations).toEqual(["0001_first.sql", "0002_second.sql"]);

    const statements = executed.map(({ sql, params }) => ({
      sql: sql.trim(),
      params,
    }));

    const appliedSql = statements.map(({ sql }) => sql);
    expect(
      appliedSql.some((sql) =>
        /create table if not exists settlehex_migrations/i.test(sql)
      )
    ).toBe(true);
    expect(appliedSql).toContain("BEGIN");
    expect(appliedSql).toContain("select 1;");
    expect(appliedSql).toContain("select 2;");

    const firstSqlIndex = appliedSql.indexOf("select 1;");
    const secondSqlIndex = appliedSql.indexOf("select 2;");
    expect(firstSqlIndex).toBeLessThan(secondSqlIndex);

    const insertedNames = statements
      .filter(({ sql }) => /insert into settlehex_migrations/i.test(sql))
      .map(({ params }) => params?.[0]);
    expect(insertedNames).toEqual(["0001_first.sql", "0002_second.sql"]);
  });

  it("skips migrations that are already recorded", async () => {
    expect(fs.existsSync(migrationsModulePath)).toBe(true);
    const { runMigrations } = await import(pathToFileURL(migrationsModulePath).href);

    const migrationsDir = createTempMigrationsDir({
      "0001_first.sql": "select 1;",
      "0002_second.sql": "select 2;",
    });
    const { executed, fakePool } = createFakePool({
      existingRows: [
        { filename: "0001_first.sql" },
        { filename: "0002_second.sql" },
      ],
    });

    const result = await runMigrations({ pool: fakePool, migrationsDir });

    expect(result.appliedMigrations).toEqual([]);
    expect(executed.some(({ sql }) => sql.trim() === "BEGIN")).toBe(false);
    expect(executed.some(({ sql }) => sql.includes("select 1;"))).toBe(false);
    expect(executed.some(({ sql }) => sql.includes("select 2;"))).toBe(false);
  });
});
