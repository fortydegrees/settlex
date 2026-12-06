import { describe, expect, it, vi } from "vitest";
import { createMatchRatingRoute } from "../api/matches/[matchID]/rating/handler.js";

const request = { params: Promise.resolve({ matchID: "game" }) };

describe("finished match rating route", () => {
  it("waits when public match metadata arrives before archive changes", async () => {
    const GET = createMatchRatingRoute({
      getArchivedMatchRating: async () => null,
      getLiveMatch: async () => ({ setupData: { matchKind: "public" } }),
    });
    const response = await GET(null, request);
    expect(response.status).toBe(202);
    expect(await response.json()).toEqual({ status: "pending" });
  });

  it("reconciles archive completion racing with live match cleanup", async () => {
    const rated = { status: "rated", changes: [{ seatId: "0", rating: "1607?", change: 107 }] };
    const GET = createMatchRatingRoute({
      getArchivedMatchRating: vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce(rated),
      getLiveMatch: async () => { throw Object.assign(new Error("Missing"), { status: 404 }); },
    });
    const response = await GET(null, request);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(rated);
  });

  it("returns terminal unrated results for historical archives without polling the live server", async () => {
    const GET = createMatchRatingRoute({
      getArchivedMatchRating: async () => ({ status: "unrated" }),
      getLiveMatch: async () => { throw new Error("Already finished"); },
    });
    const response = await GET(null, request);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "unrated" });
  });
});
