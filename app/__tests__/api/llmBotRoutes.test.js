import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMatchCreateRoute } from "../../api/matches/create/handler.js";
import { createBotOpponentsRoute } from "../../api/matches/bot-opponents/handler.js";
import { signLlmSeat } from "../../../lib/server/bots/llmConfig.js";

const botKey = "llm:openai:gpt-6.2-sol";
const account = { id: "invited-account", currentUsername: "Ada" };
const session = { account };
const postBotMatch = (payload = {}) => new Request("http://localhost/api/matches/create", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ opponentType: "bot", botKey, ...payload }),
});

beforeEach(() => {
  vi.stubEnv("SETTLEHEX_LLM_ACCOUNT_IDS", account.id);
  vi.stubEnv("SETTLEHEX_LLM_OPPONENTS", JSON.stringify([
    { provider: "openai", model: "gpt-6.2-sol", displayName: "Sol" },
  ]));
  vi.stubEnv("SETTLEHEX_LLM_SEAT_SECRET", "s".repeat(32));
  vi.stubEnv("SETTLEHEX_SETTLEGRAPH_V2_ENABLED", "0");
  vi.stubEnv("OPENAI_API_KEY", "");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("private LLM bot match API", () => {
  it("rejects unauthenticated and uninvited creation attempts before game-server access", async () => {
    const fetchImpl = vi.fn(() => { throw new Error("should not reach game server"); });
    vi.stubGlobal("fetch", fetchImpl);
    const getSessionAccount = vi.fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ account: { ...account, id: "other-account" } });
    const POST = createMatchCreateRoute({ getSessionAccount });

    expect((await POST(postBotMatch())).status).toBe(401);
    expect((await POST(postBotMatch())).status).toBe(403);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("rejects direct creation with an invited account if the requested opponent is unconfigured", async () => {
    vi.stubEnv("SETTLEHEX_LLM_OPPONENTS", "[]");
    const fetchImpl = vi.fn(() => { throw new Error("should not reach game server"); });
    vi.stubGlobal("fetch", fetchImpl);
    const POST = createMatchCreateRoute({ getSessionAccount: async () => session });

    expect((await POST(postBotMatch())).status).toBe(403);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("rejects an LLM setup passed through the human match creation path", async () => {
    const fetchImpl = vi.fn(() => { throw new Error("should not reach game server"); });
    vi.stubGlobal("fetch", fetchImpl);
    const POST = createMatchCreateRoute({ getSessionAccount: async () => session });

    expect((await POST(postBotMatch({ opponentType: "human", setupData: { botKey } }))).status).toBe(403);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("creates an unlisted two-seat duel with the configured opponent and returns the human credential", async () => {
    vi.stubEnv("GAME_SERVER_INTERNAL_URL", "http://game.internal");
    const received = [];
    const fetchImpl = vi.fn(async (url, init) => {
      received.push({ url, body: init.body ? JSON.parse(init.body) : null });
      if (url.endsWith("/create")) return Response.json({ matchID: "private-duel" });
      if (url.endsWith("/join")) {
        return Response.json({
          playerID: received.at(-1).body.playerID,
          playerCredentials: received.at(-1).body.playerID === "0" ? "human-only" : "bot-secret",
        });
      }
      return Response.json({ matchID: "private-duel" });
    });
    vi.stubGlobal("fetch", fetchImpl);
    const POST = createMatchCreateRoute({ getSessionAccount: async () => session });
    const response = await POST(postBotMatch({
      modeId: "standard-4p",
      numPlayers: 4,
      setupData: {
        boardConfig: { impossible: true },
        rulesetId: "standard",
        botKey: "forged-opponent",
        llmOwnerAccountId: "forged-owner",
        llmSignature: "forged-signature",
      },
    }));

    expect(response.status).toBe(200);
    expect(received.map(({ url }) => url)).toEqual([
      "http://game.internal/games/catan/create",
      "http://game.internal/games/catan/private-duel/join",
      "http://game.internal/games/catan/private-duel",
      "http://game.internal/games/catan/private-duel/join",
    ]);
    expect(received[0].body).toEqual({
      numPlayers: 2,
      unlisted: true,
      setupData: { modeId: "duel", rulesetId: "duel", boardSourceId: "duel-fair-official-v1", matchKind: "bot_game", botKey },
    });
    expect(received[1].body.data).toMatchObject({ participantType: "human", accountId: account.id });
    expect(received[3].body).toMatchObject({
      playerID: "1",
      playerName: "Sol",
      data: {
        participantType: "bot", botKey, llmOwnerAccountId: account.id,
        llmSignature: signLlmSeat({ matchID: "private-duel", playerID: "1", botKey, accountId: account.id }),
      },
    });
    expect(await response.json()).toEqual({
      matchID: "private-duel", playerID: "0", playerCredentials: "human-only", match: { matchID: "private-duel" },
    });
  });

  it("lists only the configured public display fields for an invited session and prevents caching", async () => {
    const GET = createBotOpponentsRoute({
      getSessionAccount: vi.fn()
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ account: { ...account, id: "other-account" } })
        .mockResolvedValueOnce(session),
    });
    const request = new Request("http://localhost/api/matches/bot-opponents?accountId=invited-account");

    expect(await (await GET(request)).json()).toEqual({ opponents: [] });
    expect(await (await GET(request)).json()).toEqual({ opponents: [] });
    const response = await GET(request);
    expect(await response.json()).toEqual({ opponents: [{ key: botKey, displayName: "Sol" }] });
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("respects the existing homepage flag for native opponents", async () => {
    vi.stubEnv("SETTLEHEX_SETTLEGRAPH_V2_ENABLED", "1");
    vi.stubEnv("NEXT_PUBLIC_SETTLEHEX_SETTLEGRAPH_V2", "0");
    const GET = createBotOpponentsRoute({ getSessionAccount: async () => session });
    const response = await GET(new Request("http://localhost/api/matches/bot-opponents"));
    expect((await response.json()).opponents.map(({ key }) => key)).toEqual([botKey]);
  });

  it("still lists hosted opponents when the native model manifest cannot be read", async () => {
    vi.stubEnv("SETTLEHEX_SETTLEGRAPH_V2_ENABLED", "1");
    vi.stubEnv("SETTLEHEX_BOT_MODEL_MANIFEST", "/dev/null/missing-manifest.json");
    const GET = createBotOpponentsRoute({ getSessionAccount: async () => session });
    const response = await GET(new Request("http://localhost/api/matches/bot-opponents"));
    expect(response.status).toBe(200);
    expect((await response.json()).opponents.map(({ key }) => key)).toEqual([botKey]);
  });

  it("keeps native play available to guests and lists both choices for an invited account", async () => {
    vi.stubEnv("SETTLEHEX_SETTLEGRAPH_V2_ENABLED", "1");
    const GET = createBotOpponentsRoute({
      getSessionAccount: vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce(session),
    });
    const request = new Request("http://localhost/api/matches/bot-opponents");

    vi.stubEnv("NEXT_PUBLIC_SETTLEHEX_SETTLEGRAPH_V2", "1");
    const guest = await (await GET(request)).json();
    expect(guest.opponents).toEqual([
      { key: "settlegraph-v2", displayName: expect.any(String) },
    ]);
    expect(await (await GET(request)).json()).toEqual({
      opponents: [...guest.opponents, { key: botKey, displayName: "Sol" }],
    });
  });
});
