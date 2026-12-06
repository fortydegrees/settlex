import { describe, expect, it } from "vitest";
import { getPublicProfile } from "../profiles/getPublicProfile.js";
import { getPlayerGameHistory } from "../profiles/getPlayerGameHistory.js";
import { decodeHistoryCursor } from "../profiles/profileGames.js";

// A pool that answers the three profile reads by their parameters: the
// account lookup (username), the summary (account id) and the games page
// (account id, limit[, after time, after id]). The real SQL is covered by
// profileHistory.postgres.test.js.
const accountRow = {
  id: "acct_ada",
  status: "claimed",
  current_username: "Ada",
  avatar_emoji: "🤠",
  avatar_color: "sky",
  created_at: "2026-04-01T12:00:00.000Z",
};

const gameRow = (index, result) => ({
  archived_match_id: `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
  replay_id: `rpl_${index}`,
  bgio_match_id: `match_${index}`,
  finished_at: new Date(Date.UTC(2026, 10, 30 - index)).toISOString(),
  cursor_finished_at: new Date(Date.UTC(2026, 10, 30 - index)).toISOString().replace("Z", "000Z"),
  player_seat_id: "0",
  result,
  opponent_seat_id: "1",
  opponent_type: index % 2 ? "bot" : "human",
  opponent_username_snapshot: index % 2 ? "Harbour" : "Bea",
});

const createPool = ({ account = accountRow, games = [] } = {}) => {
  const calls = [];
  return {
    calls,
    async connect() { return this; },
    release() {},
    async query(_sql, params) {
      if (!params || _sql.includes("WITH latest AS")) return { rows: [] };
      calls.push(params);
      if (params.length === 1 && params[0] !== account?.id) return { rows: account ? [account] : [] };
      if (params.length === 1) {
        return { rows: [{ total_games: 12, wins: 7, losses: 5, people_games: 8, people_wins: 4, bot_games: 4, bot_wins: 3 }] };
      }
      const [, limit, , afterId] = params;
      const start = afterId ? games.findIndex((game) => game.archived_match_id === afterId) + 1 : 0;
      return { rows: games.slice(start, start + limit) };
    },
  };
};

const twelveGames = Array.from({ length: 12 }, (_, i) => gameRow(i, i % 3 === 2 ? "loss" : "win"));

describe("getPublicProfile", () => {
  it("returns public identity, stats, ten-game form and five recent games", async () => {
    const profile = await getPublicProfile("ada", { pool: createPool({ games: twelveGames }) });

    expect(profile.account).toEqual({
      id: "acct_ada",
      currentUsername: "Ada",
      avatarEmoji: "🤠",
      avatarColor: "sky",
      createdAt: "2026-04-01T12:00:00.000Z",
    });
    expect(profile.account).not.toHaveProperty("status");
    expect(profile.summary).toMatchObject({ totalGames: 12, wins: 7, winRate: 58 });
    expect(profile.recentForm).toEqual(["win", "win", "loss", "win", "win", "loss", "win", "win", "loss", "win"]);
    expect(profile.recentGames.map((game) => game.matchId)).toEqual(["match_0", "match_1", "match_2", "match_3", "match_4"]);
  });

  it("returns null for a missing or unknown username without further reads", async () => {
    expect(await getPublicProfile("", { pool: createPool() })).toBeNull();
    const pool = createPool({ account: null });
    expect(await getPublicProfile("nobody", { pool })).toBeNull();
    // The current name, then names given up before; nothing else is read.
    expect(pool.calls).toEqual([["nobody"], ["nobody"]]);
  });
});

describe("getPlayerGameHistory", () => {
  it("pages by cursor, reading one game ahead to know whether more remain", async () => {
    const pool = createPool({ games: twelveGames });
    const first = await getPlayerGameHistory("Ada", { pool, pageSize: 5, opponents: "bots" });
    expect(first).toMatchObject({ pageSize: 5, opponents: "bots", total: 4, hasMore: true });
    expect(first.games.map((game) => game.matchId)).toEqual(["match_0", "match_1", "match_2", "match_3", "match_4"]);
    expect(pool.calls.at(-1)).toEqual(["acct_ada", 6]);

    const after = decodeHistoryCursor(first.nextCursor);
    expect(after).toEqual({ finishedAt: "2026-11-26T00:00:00.000000Z", id: twelveGames[4].archived_match_id });
    const second = await getPlayerGameHistory("Ada", { pool, pageSize: 5, after });
    expect(pool.calls.at(-1)).toEqual(["acct_ada", 6, after.finishedAt, after.id]);
    expect(second.games.map((game) => game.matchId)).toEqual(["match_5", "match_6", "match_7", "match_8", "match_9"]);

    const last = await getPlayerGameHistory("Ada", { pool, pageSize: 5, after: decodeHistoryCursor(second.nextCursor) });
    expect(last).toMatchObject({ hasMore: false, nextCursor: null, opponents: "all", total: 12 });
    expect(last.games.map((game) => game.matchId)).toEqual(["match_10", "match_11"]);
  });
});
