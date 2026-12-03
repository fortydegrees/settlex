import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createGuestAccount } from "../accounts/createGuestAccount.js";
import { getPlayerGameHistory } from "../profiles/getPlayerGameHistory.js";
import { getPublicProfile } from "../profiles/getPublicProfile.js";
import { archiveFinishedMatch } from "../../../server/archive/archiveFinishedMatch.js";

// Archives real finished-match records through the production archiver, then
// reads them back as a public profile and history. Skipped without a database
// (see docs/getting-started.md).
const url = process.env.MATCH_ALERT_POSTGRES_URL;
const suffix = randomUUID().replaceAll("-", "").slice(0, 10);
const userIds = [];
const matchIds = [];
let pool;

const core = ({ zeroVp, oneVp, reason, winnerId }) => ({
  buildingsByNodeId: {
    ...Object.fromEntries(Array.from({ length: zeroVp }, (_, i) => [`z${i}`, { ownerId: "0", type: "settlement" }])),
    ...Object.fromEntries(Array.from({ length: oneVp }, (_, i) => [`o${i}`, { ownerId: "1", type: "settlement" }])),
  },
  playerStateById: { "0": { devCards: [] }, "1": { devCards: [] } },
  awards: { longestRoadOwnerId: null, largestArmyOwnerId: null },
  gameOver: { winnerId, reason },
});

const archiveGame = async ({ seats, winnerId, zeroVp, oneVp, reason = "victoryPoints", finalTurn, finishedAt, playMinutes }) => {
  const matchID = `profile_${suffix}_${matchIds.length}`;
  matchIds.push(matchID);
  const players = Object.fromEntries(seats.map((seat, index) => [String(index), {
    id: index,
    name: seat.name,
    data: seat.bot
      ? { participantType: "bot", botKey: "test-bot", usernameSnapshot: seat.name }
      : { participantType: "human", accountId: seat.accountId, usernameSnapshot: seat.name, avatarSnapshot: { emoji: "🧪", color: "sky" } },
  }]));
  const state = {
    G: {
      core: core({ zeroVp, oneVp, reason, winnerId }),
      // Placement turns 1-4, normal play from turn 5.
      gameLog: [{ id: 1, turn: 1, phase: "placement" }, { id: 2, turn: 5, phase: "main" }, { id: 3, turn: finalTurn, phase: "main" }],
    },
    ctx: { turn: finalTurn, phase: "main", gameover: { winnerId } },
  };
  await archiveFinishedMatch({
    pool,
    matchID,
    serverDb: {
      fetch: async () => ({
        metadata: { gameName: "catan", players, createdAt: Date.parse(finishedAt) - 60_000, updatedAt: Date.parse(finishedAt) },
        initialState: { G: {}, ctx: { turn: 0 } },
        state,
        log: [],
      }),
    },
    convertNotation: async () => ({ status: "unavailable", errorCode: "test" }),
    playStartedAt: playMinutes ? Date.parse(finishedAt) - playMinutes * 60_000 : null,
  });
};

const createPlayer = async (label, status = "claimed") => {
  const id = `${label}_${suffix}`;
  userIds.push(id);
  await pool.query("INSERT INTO auth_users (id,name,email) VALUES ($1,$1,$2)", [id, `${id}@example.invalid`]);
  await createGuestAccount({ pool, accountId: id, status, username: id, avatarEmoji: "🧪", avatarColor: "sky" });
  return id;
};

(url ? describe : describe.skip)("public profile and game history from archived games", () => {
  let ada;
  let bea;
  let cal;

  beforeAll(async () => {
    pool = new pg.Pool({ connectionString: url });
    ada = await createPlayer("ada");
    bea = await createPlayer("bea");
    cal = await createPlayer("cal", "guest");
    await archiveGame({
      seats: [{ name: ada, accountId: ada }, { name: bea, accountId: bea }],
      winnerId: "0", zeroVp: 10, oneVp: 6, finalTurn: 35, finishedAt: "2026-11-01T10:00:00Z", playMinutes: 42,
    });
    await archiveGame({
      seats: [{ name: cal, accountId: cal }, { name: ada, accountId: ada }],
      winnerId: "1", zeroVp: 3, oneVp: 10, finalTurn: 25, finishedAt: "2026-10-01T10:00:00Z",
    });
    await archiveGame({
      seats: [{ name: "Harbour", bot: true }, { name: ada, accountId: ada }],
      winnerId: "0", zeroVp: 10, oneVp: 7, finalTurn: 30, finishedAt: "2026-11-02T10:00:00Z",
    });
    await archiveGame({
      seats: [{ name: ada, accountId: ada }, { name: bea, accountId: bea }],
      winnerId: "0", zeroVp: 4, oneVp: 5, reason: "Resignation", finalTurn: 12, finishedAt: "2026-11-03T10:00:00Z",
    });
    // Bea renames after playing: Ada's history follows the account.
    await pool.query("UPDATE accounts SET current_username = $2 WHERE id = $1", [bea, `bea_renamed_${suffix}`]);
  });

  afterAll(async () => {
    await pool.query("DELETE FROM archived_matches WHERE bgio_match_id = ANY($1::text[])", [matchIds]);
    await pool.query("DELETE FROM auth_users WHERE id = ANY($1::text[])", [userIds]);
    await pool.end();
  });

  it("summarises results, form and recent games for the player", async () => {
    const profile = await getPublicProfile(ada.toUpperCase(), { pool });
    expect(profile.account.currentUsername).toBe(ada);
    expect(profile.summary).toEqual({
      totalGames: 4, wins: 3, losses: 1, winRate: 75,
      people: { games: 3, wins: 3 }, bots: { games: 1, wins: 0 },
    });
    expect(profile.recentForm).toEqual(["win", "loss", "win", "win"]);
    expect(profile.recentGames.map((game) => [
      game.result, game.score, game.turns, game.ending, game.opponent.name, game.opponent.username, game.durationMs,
    ])).toEqual([
      ["win", { player: 4, opponent: 5 }, 8, "resignation", `bea_renamed_${suffix}`, `bea_renamed_${suffix}`, null],
      ["loss", { player: 7, opponent: 10 }, 26, "points", "Harbour", null, null],
      ["win", { player: 10, opponent: 6 }, 31, "points", `bea_renamed_${suffix}`, `bea_renamed_${suffix}`, 42 * 60_000],
      // A guest opponent is named but not linked.
      ["win", { player: 10, opponent: 3 }, 21, "points", cal, null, null],
    ]);
  });

  it("pages and filters the full history", async () => {
    const firstPage = await getPlayerGameHistory(ada, { pool, pageSize: 2 });
    expect(firstPage).toMatchObject({ page: 1, pageCount: 2, total: 4 });
    expect(firstPage.games).toHaveLength(2);
    const secondPage = await getPlayerGameHistory(ada, { pool, pageSize: 2, page: "2" });
    expect(secondPage.games.map((game) => game.finishedAt)).toEqual(["2026-11-01T10:00:00.000Z", "2026-10-01T10:00:00.000Z"]);
    const bots = await getPlayerGameHistory(ada, { pool, opponents: "bots" });
    expect(bots).toMatchObject({ opponents: "bots", total: 1 });
    expect(bots.games.map((game) => game.opponent.kind)).toEqual(["bot"]);
    const beyond = await getPlayerGameHistory(ada, { pool, page: 9 });
    expect(beyond.games).toEqual([]);
  });

  it("has no public profile or history for a guest", async () => {
    expect(await getPublicProfile(cal, { pool })).toBeNull();
    expect(await getPlayerGameHistory(cal, { pool })).toBeNull();
  });

  it("shows the same games from the opponent's side", async () => {
    const profile = await getPublicProfile(`bea_renamed_${suffix}`, { pool });
    expect(profile.summary).toMatchObject({ totalGames: 2, wins: 0, losses: 2 });
    expect(profile.recentGames[0]).toMatchObject({ result: "loss", score: { player: 5, opponent: 4 } });
  });

  it("returns null for an unknown player", async () => {
    expect(await getPublicProfile(`nobody_${suffix}`, { pool })).toBeNull();
    expect(await getPlayerGameHistory(`nobody_${suffix}`, { pool })).toBeNull();
  });
});
