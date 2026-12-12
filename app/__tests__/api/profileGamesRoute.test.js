import { describe, expect, it, vi } from "vitest";
import { createProfileGamesRoute } from "../../api/profiles/[username]/games/handler.js";
import { encodeHistoryCursor } from "../../../lib/server/profiles/profileGames.js";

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
  pageSize: 20,
  total: 21,
  games: [{ matchId: "match_1", result: "win" }],
  hasMore: true,
  nextCursor: "next-page",
};

const cursor = encodeHistoryCursor({ finishedAt: "2026-11-30T18:00:00.123456Z", id: "6f1c2b9e-3a4d-4e5f-8a7b-9c0d1e2f3a4b" });

const call = (route, url, username = "Ada") =>
  route(new Request(url), { params: Promise.resolve({ username }) });

describe("GET /api/profiles/[username]/games", () => {
  it.each(["Guest 4821", "Guest%204821"])("loads a guest's history with route parameter %s", async (param) => {
    const getPlayerGameHistory = vi.fn().mockResolvedValue(history);
    const route = createProfileGamesRoute({ getPlayerGameHistory });
    const response = await call(route, "http://test/api/profiles/Guest%204821/games", param);
    expect(response.status).toBe(200);
    expect(getPlayerGameHistory).toHaveBeenCalledWith("Guest 4821", { after: null, opponents: undefined });
  });

  it("passes the cursor and filter through and never returns the account id", async () => {
    const getPlayerGameHistory = vi.fn().mockResolvedValue(history);
    const route = createProfileGamesRoute({ getPlayerGameHistory });

    const response = await call(route, `http://test/api/profiles/Ada/games?cursor=${cursor}&opponents=people`);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(getPlayerGameHistory).toHaveBeenCalledWith("Ada", {
      after: { finishedAt: "2026-11-30T18:00:00.123456Z", id: "6f1c2b9e-3a4d-4e5f-8a7b-9c0d1e2f3a4b" },
      opponents: "people",
    });
    expect(body.player).toEqual({ username: "Ada", avatarEmoji: "🤠", avatarColor: "sky", joinedAt: "2026-04-01T12:00:00.000Z" });
    expect(body).toMatchObject({ total: 21, games: history.games, hasMore: true, nextCursor: "next-page" });
    expect(JSON.stringify(body)).not.toContain("acct_private");
  });

  it("starts from the newest game without a cursor and refuses one it didn't issue", async () => {
    const getPlayerGameHistory = vi.fn().mockResolvedValue(history);
    const route = createProfileGamesRoute({ getPlayerGameHistory });

    expect((await call(route, "http://test/api/profiles/Ada/games")).status).toBe(200);
    expect(getPlayerGameHistory).toHaveBeenCalledWith("Ada", { after: null, opponents: undefined });

    for (const bad of ["", "not-a-cursor", encodeHistoryCursor({ finishedAt: "yesterday", id: "x" })]) {
      const response = await call(route, `http://test/api/profiles/Ada/games?cursor=${bad}`);
      expect(response.status).toBe(400);
    }
    // The old ?page= is ignored, never an error.
    expect((await call(route, "http://test/api/profiles/Ada/games?page=99999999999999999999")).status).toBe(200);
    expect(getPlayerGameHistory).toHaveBeenCalledTimes(2);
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
