import { describe, expect, it, vi } from "vitest";
import { createProfileGamesRoute } from "../../api/profiles/[username]/games/handler.js";

const history = {
  account: {
    id: "acct_private",
    currentUsername: "Ada",
    avatarEmoji: "🤠",
    avatarColor: "sky",
    createdAt: "2026-04-01T12:00:00.000Z",
  },
  summary: { totalGames: 1, wins: 1, losses: 0, winRate: 100, people: { games: 1, wins: 1 }, bots: { games: 0, wins: 0 } },
  opponents: "people",
  page: 2,
  pageSize: 20,
  total: 21,
  pageCount: 2,
  games: [{ matchId: "match_1", result: "win" }],
};

const call = (route, url, username = "Ada") =>
  route(new Request(url), { params: Promise.resolve({ username }) });

describe("GET /api/profiles/[username]/games", () => {
  it("passes page and filter through and never returns the account id", async () => {
    const getPlayerGameHistory = vi.fn().mockResolvedValue(history);
    const route = createProfileGamesRoute({ getPlayerGameHistory });

    const response = await call(route, "http://test/api/profiles/Ada/games?page=2&opponents=people");
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(getPlayerGameHistory).toHaveBeenCalledWith("Ada", { page: "2", opponents: "people" });
    expect(body.player).toEqual({ username: "Ada", avatarEmoji: "🤠", avatarColor: "sky", joinedAt: "2026-04-01T12:00:00.000Z" });
    expect(body).toMatchObject({ page: 2, pageCount: 2, total: 21, games: history.games });
    expect(JSON.stringify(body)).not.toContain("acct_private");
  });

  it("answers 404 for an unknown player and 500 without leaking the error", async () => {
    const missing = createProfileGamesRoute({ getPlayerGameHistory: vi.fn().mockResolvedValue(null) });
    expect((await call(missing, "http://test/api/profiles/x/games", "x")).status).toBe(404);

    const failing = createProfileGamesRoute({
      getPlayerGameHistory: vi.fn().mockRejectedValue(new Error("connection string postgres://secret")),
    });
    const response = await call(failing, "http://test/api/profiles/Ada/games");
    expect(response.status).toBe(500);
    expect(JSON.stringify(await response.json())).not.toContain("secret");
  });
});
