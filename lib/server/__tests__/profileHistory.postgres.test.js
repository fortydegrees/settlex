import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createGuestAccount } from "../accounts/createGuestAccount.js";
import { getPlayerGameHistory } from "../profiles/getPlayerGameHistory.js";
import { getPublicProfile } from "../profiles/getPublicProfile.js";
import { decodeHistoryCursor } from "../profiles/profileGames.js";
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

const archiveGame = async ({ seats, winnerId, zeroVp, oneVp, reason = "victoryPoints", finalTurn, phase = "main", finishedAt, playMinutes }) => {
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
    ctx: { turn: finalTurn, phase, gameover: { winnerId } },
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

// As updateGuestIdentity records a rename: the old name's history row closes.
const rename = async (accountId, username) => {
  await pool.query("UPDATE username_history SET ended_at = NOW() WHERE account_id = $1 AND ended_at IS NULL", [accountId]);
  await pool.query("INSERT INTO username_history (account_id, username) VALUES ($1, $2)", [accountId, username]);
  await pool.query("UPDATE accounts SET current_username = $2 WHERE id = $1", [accountId, username]);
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
    await rename(bea, `bea_renamed_${suffix}`);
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

  it("pages the full history by cursor and filters it", async () => {
    const firstPage = await getPlayerGameHistory(ada, { pool, pageSize: 2 });
    expect(firstPage).toMatchObject({ total: 4, hasMore: true });
    expect(firstPage.games).toHaveLength(2);
    const secondPage = await getPlayerGameHistory(ada, { pool, pageSize: 2, after: decodeHistoryCursor(firstPage.nextCursor) });
    expect(secondPage.games.map((game) => game.finishedAt)).toEqual(["2026-11-01T10:00:00.000Z", "2026-10-01T10:00:00.000Z"]);
    expect(secondPage).toMatchObject({ hasMore: false, nextCursor: null });
    const bots = await getPlayerGameHistory(ada, { pool, opponents: "bots" });
    expect(bots).toMatchObject({ opponents: "bots", total: 1, hasMore: false });
    expect(bots.games.map((game) => game.opponent.kind)).toEqual(["bot"]);
  });

  it("reads older archives without facts the same way", async () => {
    const withFacts = (await getPlayerGameHistory(ada, { pool })).games;
    const ids = withFacts.map((game) => game.archivedMatchId);
    await pool.query("UPDATE archived_matches SET summary_json = summary_json - 'gameFacts' WHERE id = ANY($1::uuid[])", [ids]);
    try {
      expect((await getPlayerGameHistory(ada, { pool })).games).toEqual(withFacts);
    } finally {
      // Put the facts back from the replay row's copy of the summary.
      await pool.query(`
        UPDATE archived_matches am SET summary_json = am.summary_json || jsonb_build_object('gameFacts', r.summary_json -> 'gameFacts')
        FROM archived_match_replays r WHERE r.archived_match_id = am.id AND am.id = ANY($1::uuid[])
      `, [ids]);
    }
  });

  it("keeps later pages in place when a game finishes, and breaks finish-time ties", async () => {
    const dee = await createPlayer("dee");
    // Three games finished in the same instant, then one more after paging began.
    for (let i = 0; i < 3; i += 1) {
      await archiveGame({
        seats: [{ name: dee, accountId: dee }, { name: "Harbour", bot: true }],
        winnerId: "0", zeroVp: 10, oneVp: i, finalTurn: 20, finishedAt: "2026-11-05T10:00:00Z",
      });
    }
    const seen = [];
    let page = await getPlayerGameHistory(dee, { pool, pageSize: 1 });
    seen.push(...page.games.map((game) => game.archivedMatchId));
    await archiveGame({
      seats: [{ name: dee, accountId: dee }, { name: "Harbour", bot: true }],
      winnerId: "0", zeroVp: 10, oneVp: 9, finalTurn: 20, finishedAt: "2026-11-06T10:00:00Z",
    });
    while (page.hasMore) {
      page = await getPlayerGameHistory(dee, { pool, pageSize: 1, after: decodeHistoryCursor(page.nextCursor) });
      seen.push(...page.games.map((game) => game.archivedMatchId));
    }
    // Each of the three original games once; the new one belongs on top.
    expect(seen).toHaveLength(3);
    expect(new Set(seen).size).toBe(3);
  });

  it("shows a forfeit before the start without a score or turns", async () => {
    const eve = await createPlayer("eve");
    await archiveGame({
      seats: [{ name: eve, accountId: eve }, { name: "Harbour", bot: true }],
      winnerId: "1", zeroVp: 0, oneVp: 0, reason: "Disconnect Forfeit", finalTurn: 0, phase: "preGame",
      finishedAt: "2026-11-07T10:00:00Z",
    });
    const [game] = (await getPlayerGameHistory(eve, { pool })).games;
    expect(game).toMatchObject({ result: "loss", started: false, score: { player: null, opponent: null }, turns: null, ending: "disconnect" });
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

  it("finds a player by a name they gave up, unless someone holds it now", async () => {
    const byOldName = await getPublicProfile(bea.toUpperCase(), { pool });
    expect(byOldName.account.currentUsername).toBe(`bea_renamed_${suffix}`);
    expect((await getPlayerGameHistory(bea, { pool })).account.currentUsername).toBe(`bea_renamed_${suffix}`);

    // A guest's old name leads nowhere: guests have no public profile.
    await rename(cal, `cal_renamed_${suffix}`);
    expect(await getPublicProfile(cal, { pool })).toBeNull();

    // Once someone else takes the name, it is theirs.
    const taker = await createPlayer("taker");
    await rename(taker, bea);
    expect((await getPublicProfile(bea, { pool })).account.id).toBe(taker);
  });

  it("returns null for an unknown player", async () => {
    expect(await getPublicProfile(`nobody_${suffix}`, { pool })).toBeNull();
    expect(await getPlayerGameHistory(`nobody_${suffix}`, { pool })).toBeNull();
  });
});
