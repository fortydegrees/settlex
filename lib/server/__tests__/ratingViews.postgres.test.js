import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getLeaderboard } from "../ratings/getLeaderboard.js";
import { getArchivedMatchRating } from "../matches/getArchivedMatchRating.js";
import { getPublicProfile } from "../profiles/getPublicProfile.js";

const url = process.env.RATINGS_POSTGRES_URL;
const at = Date.UTC(2018, 4, 1);
const day = 86_400_000;

// Controlled ledger values exercise exact date and rounding boundaries. The
// archive suite covers generating these same rows through real Glicko updates.
describe.skipIf(!url)("public rating views over recorded changes", () => {
  const prefix = randomUUID().slice(0, 8);
  const accountIds = [];
  const matchIds = [];
  let pool, rise, fall, flat, guest, fresh, inactive, settling, returnMatch;

  async function account(name, status = "claimed") {
    const id = prefix + name;
    accountIds.push(id);
    await pool.query("INSERT INTO auth_users (id,name,email) VALUES ($1,$1,$2)", [id, id + "@example.invalid"]);
    await pool.query("INSERT INTO accounts (id,status,current_username,avatar_emoji,avatar_color) VALUES ($1,$2,$1,'🌊','sky')", [id, status]);
    return id;
  }

  async function record(id, age, before, after, count, rd = 50, beforeRd = rd, previousAge = null) {
    const matchId = randomUUID();
    matchIds.push(matchId);
    const when = new Date(at - age * day);
    const { rows } = await pool.query(`INSERT INTO archived_matches
      (bgio_match_id,replay_id,game_name,player_count,finished_at,match_kind)
      VALUES ($1,$1,'catan',2,$2,'public') RETURNING id`, [matchId, when]);
    const result = after >= before ? "win" : "loss";
    await pool.query(`INSERT INTO archived_match_players (archived_match_id,seat_id,participant_type,account_id,username_snapshot,result)
      VALUES ($1,'0','human',$2,$2,$3)`, [rows[0].id, id, result]);
    await pool.query(`INSERT INTO rating_changes (archived_match_id,seat_id,account_id,rated_at,rating_before,rating_after,
      deviation_before,deviation_after,volatility_before,volatility_after,rated_games_after,last_rated_at,last_rated_at_before)
      VALUES ($1,'0',$2,$3,$4,$5,$8,$6,0.06,0.06,$7,$3,$9)`,
    [rows[0].id, id, when, before, after, rd, count, beforeRd, previousAge == null ? null : new Date(at - previousAge * day)]);
    return matchId;
  }

  beforeAll(async () => {
    pool = new pg.Pool({ connectionString: url });
    [rise, fall, flat, fresh, inactive, settling] = await Promise.all(
      ["Rise", "Fall", "Flat", "Fresh", "Idle", "Settling"].map(name => account(name)),
    );
    guest = await account("Guest", "guest");
    await record(rise, 31, 1580, 1549.49, 20);
    await record(rise, 30, 1549.49, 1562.0, 21);
    await record(rise, 1, 1562.0, 1570.1, 22);
    returnMatch = await record(fall, 1, 1581.9, 1570.4, 22, 105, 100, 24);
    await record(flat, 2, 1550.1, 1562.3, 11);
    await record(flat, 1, 1562.3, 1550.3, 12);
    await record(guest, 1, 1650, 1675, 24);
    await record(inactive, 31, 1450, 1460, 15);
    await record(settling, 1, 1500, 1607, 1, 209);
  });

  afterAll(async () => {
    await pool.query("DELETE FROM archived_matches WHERE bgio_match_id = ANY($1)", [matchIds]);
    await pool.query("DELETE FROM auth_users WHERE id = ANY($1)", [accountIds]);
    await pool.end();
  });

  it("ranks rounded ties, includes the full 30th day and keeps real flat history", async () => {
    const board = await getLeaderboard({ pool, at, viewerAccountId: flat, limit: 2 });
    expect(board.total).toBe(3);
    expect(board.rows.map(r => r.rank)).toEqual([1, 1]);
    const rising = board.rows.find(r => r.accountId === rise);
    expect(rising.trend.change).toBe(21);
    expect(rising.trend.points.map(p => p.rating)).toEqual([1549, 1562, 1570]);
    expect(board.rows.find(r => r.accountId === fall).trend.change).toBe(-12);
    expect(board.yourPlace).toMatchObject({ accountId: flat, rank: 3, trend: { change: 0 } });
    expect(board.yourPlace.trend.points.map(p => p.rating)).toEqual([1550, 1562, 1550]);
    const all = await getLeaderboard({ pool, at, viewerAccountId: flat, limit: 3 });
    expect(all.yourPlace).toBeNull();
    expect(all.settlingRows.map(r => r.accountId)).toEqual([settling]);
    expect((await getLeaderboard({ pool, at, viewerAccountId: flat, view: "around" })).rows).toEqual(all.rows);
  });

  it("marks a returning player who re-settles after inactivity", async () => {
    const result = await getArchivedMatchRating(returnMatch, { pool });
    expect(result.changes[0]).toMatchObject({ change: -12, rating: "1570", settled: true, provisional: false });
  });

  it("keeps guests, inactive accounts and new players out of the rankings with accurate personal states", async () => {
    const personal = async id => (await getLeaderboard({ pool, at, viewerAccountId: id })).viewerRating;
    expect(await personal(guest)).toMatchObject({ rank: null, claimed: false, provisional: false, label: "1675" });
    expect(await personal(fresh)).toMatchObject({ rank: null, label: "1500?", ratedGames: 0, trend: { points: [], change: null } });
    expect(await personal(inactive)).toMatchObject({ rank: null, label: "1460", trend: { points: [], change: null } });
    expect(await personal(settling)).toMatchObject({ rank: null, label: "1607?", ratedGames: 1 });
    expect(await personal(null)).toBeNull();
  });

  it("reads the same rank and movement on profiles while keeping the last-game chart independent of the date window", async () => {
    const profile = await getPublicProfile(rise, { pool, at });
    expect(profile.rating).toMatchObject({ rank: 1, label: "1570", peak: 1570, history: [1549, 1562, 1570], trend: { change: 21 } });
    expect(profile.recentGames.map(g => g.ratingChange)).toEqual([8, 13, -31]);
    expect((await getPublicProfile(fresh, { pool, at })).rating).toMatchObject({ peak: null, history: [], rank: null });
  });
});
