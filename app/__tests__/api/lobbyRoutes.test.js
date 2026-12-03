import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const load = async (...segments) => {
  const href = pathToFileURL(path.join(repoRoot, ...segments)).href.replaceAll("%5B", "[").replaceAll("%5D", "]");
  return import(`${href}?t=${Date.now()}`);
};

const signedIn = vi.fn(async () => ({ account: { id: "acct_host", currentUsername: "Ada" } }));
const signedOut = vi.fn(async () => null);
const lobbySetupData = {
  modeId: "duel", rulesetId: "duel", boardSourceId: "duel-fair-official-v1", matchKind: "lobby",
  lobby: { visibility: "public", hostAccountId: "acct_host", hostSeatId: "0", createdAt: "2026-12-03T10:00:00.000Z" },
};

afterEach(() => vi.resetModules());

describe("lobby API routes", () => {
  it("creates a lobby for a signed-in account and stores the host's seat credential", async () => {
    const { createLobbyCreateRoute } = await load("app", "api", "lobbies", "handler.js");
    const createLobbyForAccount = vi.fn(async () => ({
      matchID: "lobby_1", playerID: "0", playerCredentials: "secret", lobbyUrl: "/g/lobby_1",
    }));

    const refused = await createLobbyCreateRoute({ getSessionAccount: signedOut, createLobbyForAccount })(
      new Request("http://localhost/api/lobbies", { method: "POST", body: "{}" })
    );
    expect(refused.status).toBe(401);
    expect(createLobbyForAccount).not.toHaveBeenCalled();

    const response = await createLobbyCreateRoute({ getSessionAccount: signedIn, createLobbyForAccount })(
      new Request("http://localhost/api/lobbies", { method: "POST", body: JSON.stringify({ visibility: "public" }) })
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ matchID: "lobby_1", lobbyUrl: "/g/lobby_1" });
    expect(createLobbyForAccount).toHaveBeenCalledWith(expect.objectContaining({ options: { visibility: "public" } }));
    expect(response.headers.get("set-cookie")).toContain("Path=/g/lobby_1");
  });

  it("passes the seat's credentials to start and surfaces lobby errors with their code", async () => {
    const { createLobbyStartRoute } = await load("app", "api", "lobbies", "[matchID]", "start", "handler.js");
    const startLobbyForAccount = vi.fn(async () => {
      throw Object.assign(new Error("Only the host can start the game."), { status: 403, code: "NOT_HOST" });
    });
    const POST = createLobbyStartRoute({
      getSessionAccount: signedIn,
      startLobbyForAccount,
      withMatchMutationLock: ({ run }) => run(),
    });
    const params = Promise.resolve({ matchID: "lobby_1" });

    const missing = await POST(new Request("http://localhost", { method: "POST", body: JSON.stringify({ playerID: "1" }) }), { params });
    expect(missing.status).toBe(400);

    const response = await POST(
      new Request("http://localhost", { method: "POST", body: JSON.stringify({ playerID: "1", credentials: "c1" }) }),
      { params }
    );
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ code: "NOT_HOST" });
    expect(startLobbyForAccount).toHaveBeenCalledWith(expect.objectContaining({ matchID: "lobby_1", playerID: "1", credentials: "c1" }));
  });

  it("refuses to seat players in a lobby through the generic match join", async () => {
    const { createMatchJoinRoute } = await load("app", "api", "matches", "join", "handler.js");
    const joinMatchForAccount = vi.fn();
    const POST = createMatchJoinRoute({
      getSessionAccount: signedIn,
      getLiveMatch: async () => ({ matchID: "lobby_1", setupData: lobbySetupData, players: [{ id: 0, name: "Ada" }, { id: 1 }] }),
      joinMatchForAccount,
      withMatchMutationLock: ({ run }) => run(),
    });
    const response = await POST(new Request("http://localhost/api/matches/join", {
      method: "POST", body: JSON.stringify({ matchID: "lobby_1", playerID: "1" }),
    }));
    expect(response.status).toBe(403);
    expect(joinMatchForAccount).not.toHaveBeenCalled();
  });

  it("keeps lobbies out of the public matchmaking pool", async () => {
    const { listPublicOpenMatches } = await load("lib", "server", "matches", "listPublicOpenMatches.js");
    const fetchImpl = async () => new Response(JSON.stringify({
      matches: [
        { matchID: "lobby_1", setupData: lobbySetupData, players: [{ id: 0, name: "Ada" }, { id: 1 }] },
        { matchID: "queue_1", setupData: { modeId: "duel" }, players: [{ id: 0, name: "Bo" }, { id: 1 }] },
      ],
    }));
    const open = await listPublicOpenMatches({ fetchImpl, baseUrl: "http://game" });
    expect(open.map((match) => match.matchID)).toEqual(["queue_1"]);
  });
});
