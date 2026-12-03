import { describe, expect, it } from "vitest";
import { getPublicProfile } from "../profiles/getPublicProfile.js";
import { getPlayerGameHistory } from "../profiles/getPlayerGameHistory.js";

// A pool that answers the three profile reads by their parameters: the
// account lookup (username), the summary (account id) and the games page
// (account id, limit[, offset]). The real SQL is covered by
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
  archived_match_id: `arch_${index}`,
  replay_id: `rpl_${index}`,
  bgio_match_id: `match_${index}`,
  finished_at: new Date(Date.UTC(2026, 10, 30 - index)).toISOString(),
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
    async query(_sql, params) {
      calls.push(params);
      if (params.length === 1 && params[0] !== account?.id) return { rows: account ? [account] : [] };
      if (params.length === 1) {
        return { rows: [{ total_games: 12, wins: 7, losses: 5, people_games: 8, people_wins: 4, bot_games: 4, bot_wins: 3 }] };
      }
      const [, limit, offset = 0] = params;
      return { rows: games.slice(offset, offset + limit) };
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
    expect(pool.calls).toHaveLength(1);
  });
});

describe("getPlayerGameHistory", () => {
  it("pages from a sanitised page number and filter", async () => {
    const pool = createPool({ games: twelveGames });
    const history = await getPlayerGameHistory("Ada", { pool, page: "2", pageSize: 5, opponents: "bots" });
    expect(history).toMatchObject({ page: 2, pageSize: 5, opponents: "bots", total: 4, pageCount: 1 });
    expect(history.games.map((game) => game.matchId)).toEqual(["match_5", "match_6", "match_7", "match_8", "match_9"]);

    const fallback = await getPlayerGameHistory("Ada", { pool, page: "-3", opponents: "everyone" });
    expect(fallback).toMatchObject({ page: 1, opponents: "all", total: 12 });
  });
});
