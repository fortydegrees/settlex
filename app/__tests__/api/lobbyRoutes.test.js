import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const load = async (...segments) => {
  const href = pathToFileURL(path.join(repoRoot, ...segments)).href.replaceAll("%5B", "[").replaceAll("%5D", "]");
  return import(`${href}?t=${Date.now()}`);
};

const account = { id: "acct_host", currentUsername: "Ada" };
const signedIn = vi.fn(async () => ({ account }));
const signedOut = vi.fn(async () => null);
const post = (url, body) => new Request(url, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) });

afterEach(() => vi.resetModules());

describe("lobby API routes", () => {
  it("creates a lobby only for a signed-in account", async () => {
    const { createLobbyCreateRoute } = await load("app", "api", "lobbies", "handler.js");
    const service = { create: vi.fn(async () => ({ lobbyId: "abcdef123", lobbyUrl: "/lobby/abcdef123" })) };

    const refused = await createLobbyCreateRoute({ getSessionAccount: signedOut, getService: () => service })(post("http://localhost/api/lobbies", {}));
    expect(refused.status).toBe(401);

    const created = await createLobbyCreateRoute({ getSessionAccount: signedIn, getService: () => service })(
      post("http://localhost/api/lobbies", { visibility: "public", preset: "standard" })
    );
    expect(created.status).toBe(200);
    expect(service.create).toHaveBeenCalledWith(expect.objectContaining({ account, options: { visibility: "public", preset: "standard" } }));
  });

  it("lists the viewer’s rooms once and keeps private rooms out of other viewers’ responses", async () => {
    const { createLobbyListRoute } = await load("app", "api", "lobbies", "handler.js");
    const open = [{ id: "public" }, { id: "other" }];
    const service = {
      listPublic: async () => ({ open, live: [] }),
      listAccountRooms: async ({ account: viewer }) => viewer?.id === account.id ? [{ id: "private" }, open[0]] : [],
    };
    const list = (session) => createLobbyListRoute({ getSessionAccount: session, getService: () => service })(
      new Request("http://localhost/api/lobbies")
    );
    const own = await list(signedIn);
    expect(own.headers.get("X-SettleHex-Account")).toBe(account.id);
    expect(own.headers.get("cache-control")).toContain("no-store");
    expect(await own.json()).toEqual({ mine: [{ id: "private" }, open[0]], open: [open[1]], live: [] });
    expect(await (await list(signedOut)).json()).toEqual({ mine: [], open, live: [] });
  });

  it("lets anyone with the link look at a lobby, signed in or not", async () => {
    const { createLobbyViewRoute } = await load("app", "api", "lobbies", "[lobbyID]", "handler.js");
    const service = { get: vi.fn(async ({ account: viewer }) => ({ id: "abcdef123", viewer: { seated: Boolean(viewer) } })) };
    const response = await createLobbyViewRoute({ getSessionAccount: signedOut, getService: () => service })(
      new Request("http://localhost/api/lobbies/abcdef123"), { params: Promise.resolve({ lobbyID: "abcdef123" }) }
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ id: "abcdef123", viewer: { seated: false } });

    const bad = await createLobbyViewRoute({ getSessionAccount: signedOut, getService: () => service })(
      new Request("http://localhost/api/lobbies/x"), { params: Promise.resolve({ lobbyID: "../x" }) }
    );
    expect(bad.status).toBe(404);
  });

  it("refuses unknown actions and signed-out players, and passes errors through with their status", async () => {
    const { createLobbyActionRoute } = await load("app", "api", "lobbies", "[lobbyID]", "[action]", "handler.js");
    const service = { start: vi.fn(async () => { throw Object.assign(new Error("Only the host can do that."), { status: 403, code: "NOT_HOST" }); }) };
    const route = (getSessionAccount) => createLobbyActionRoute({ getSessionAccount, getService: () => service });
    const params = (action) => ({ params: Promise.resolve({ lobbyID: "abcdef123", action }) });

    expect((await route(signedIn)(post("http://localhost/x"), params("explode"))).status).toBe(404);
    expect((await route(signedOut)(post("http://localhost/x"), params("start"))).status).toBe(401);
    const refused = await route(signedIn)(post("http://localhost/x"), params("start"));
    expect(refused.status).toBe(403);
    expect(await refused.json()).toEqual({ error: "Only the host can do that.", code: "NOT_HOST" });
  });

  it("keeps a directory click from claiming a seat under a different account", async () => {
    const { createLobbyActionRoute } = await load("app", "api", "lobbies", "[lobbyID]", "[action]", "handler.js");
    const service = { join: vi.fn() };
    const route = createLobbyActionRoute({ getSessionAccount: signedIn, getService: () => service });
    const request = new Request("http://localhost/x", { method: "POST", headers: { "X-SettleHex-Account": "previous-account" } });
    const response = await route(request, { params: Promise.resolve({ lobbyID: "abcdef123", action: "arrive" }) });
    expect(await response.json()).toMatchObject({ code: "ACCOUNT_CHANGED" });
    expect(service.join).not.toHaveBeenCalled();
  });

  it("rejects chat from a composer belonging to a different signed-in account", async () => {
    const { createLobbyActionRoute } = await load("app", "api", "lobbies", "[lobbyID]", "[action]", "handler.js");
    const service = { sendMessage: vi.fn(async () => ({ id: "m" })) };
    const response = await createLobbyActionRoute({ getSessionAccount: signedIn, getService: () => service })(
      post("http://localhost/x", { accountId: "previous-account", text: "hello", requestId: "m" }),
      { params: { lobbyID: "abcdef123", action: "chat" } }
    );
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ code: "ACCOUNT_CHANGED" });
    expect(service.sendMessage).not.toHaveBeenCalled();
  });

  it("hands a player their game seat as a cookie scoped to that game", async () => {
    const { createLobbyActionRoute } = await load("app", "api", "lobbies", "[lobbyID]", "[action]", "handler.js");
    const service = { enter: vi.fn(async () => ({ lobby: {}, game: { matchID: "game_1", playerID: "1", credentials: "secret" } })) };
    const response = await createLobbyActionRoute({ getSessionAccount: signedIn, getService: () => service })(
      post("http://localhost/x"), { params: Promise.resolve({ lobbyID: "abcdef123", action: "enter" }) }
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toMatch(/Path=\/g\/game_1/);
  });

  it("forwards the original visit on leave and still accepts an older bodyless request", async () => {
    const { createLobbyActionRoute } = await load("app", "api", "lobbies", "[lobbyID]", "[action]", "handler.js");
    const service = { leave: vi.fn(async () => ({})) };
    const route = createLobbyActionRoute({ getSessionAccount: signedIn, getService: () => service });
    const params = { params: Promise.resolve({ lobbyID: "abcdef123", action: "leave" }) };
    expect((await route(post("http://localhost/x", { accountId: account.id, seatKey: "first-visit" }), params)).status).toBe(200);
    expect(service.leave).toHaveBeenCalledWith(expect.objectContaining({ account, seatKey: "first-visit" }));
    expect((await route(post("http://localhost/x"), params)).status).toBe(200);
    expect(service.leave).toHaveBeenCalledTimes(2);
  });

  it("passes the host's changes to the lobby", async () => {
    const { createLobbyActionRoute } = await load("app", "api", "lobbies", "[lobbyID]", "[action]", "handler.js");
    const service = { configure: vi.fn(async () => ({ id: "abcdef123" })) };
    await createLobbyActionRoute({ getSessionAccount: signedIn, getService: () => service })(
      post("http://localhost/x", { settings: { victoryPoints: 12 } }), { params: Promise.resolve({ lobbyID: "abcdef123", action: "settings" }) }
    );
    expect(service.configure).toHaveBeenCalledWith(expect.objectContaining({ lobbyId: "abcdef123", account, patch: { settings: { victoryPoints: 12 } } }));
  });
});

describe("lobby event stream", () => {
  const params = { params: Promise.resolve({ lobbyID: "abcdef123" }) };
  const readFrames = async (reader, count) => {
    const decoder = new TextDecoder();
    let text = "";
    while ((text.match(/^event: lobby$/gm) ?? []).length < count) {
      const { value, done } = await reader.read();
      if (done) break;
      text += decoder.decode(value);
    }
    return [...text.matchAll(/^data: (.*)$/gm)].map((match) => JSON.parse(match[1]));
  };
  const fakeHub = () => {
    const listeners = new Set();
    return {
      subscribe: vi.fn((_lobbyId, listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      }),
      change: () => listeners.forEach((listener) => listener()),
      get size() {
        return listeners.size;
      },
    };
  };

  it("sends the lobby, then each change, and skips reads that changed nothing", async () => {
    const { createLobbyEventsRoute } = await load("app", "api", "lobbies", "[lobbyID]", "events", "handler.js");
    const states = [{ status: "open", n: 1 }, { status: "open", n: 1 }, { status: "open", n: 2 }];
    const service = { get: vi.fn(async () => states.shift() ?? { status: "open", n: 2 }) };
    const hub = fakeHub();
    const response = await createLobbyEventsRoute({
      getSessionAccount: signedIn, getService: () => service, getHub: () => hub, setTicker: () => 1, clearTicker: () => {},
    })(new Request("http://localhost/api/lobbies/abcdef123/events"), params);

    expect(response.headers.get("content-type")).toMatch(/^text\/event-stream/);
    const reader = response.body.getReader();
    expect(await readFrames(reader, 1)).toEqual([{ status: "open", n: 1 }]);

    hub.change(); // same lobby: nothing sent
    await vi.waitFor(() => expect(service.get).toHaveBeenCalledTimes(2));
    hub.change(); // n changed: sent
    expect(await readFrames(reader, 1)).toEqual([{ status: "open", n: 2 }]);
    await reader.cancel();
    expect(hub.size).toBe(0);
  });

  it("ends the stream after sending a started lobby", async () => {
    const { createLobbyEventsRoute } = await load("app", "api", "lobbies", "[lobbyID]", "events", "handler.js");
    const service = { get: vi.fn(async () => ({ status: "started", gameMatchID: "m1" })) };
    const hub = fakeHub();
    const response = await createLobbyEventsRoute({
      getSessionAccount: signedOut, getService: () => service, getHub: () => hub, setTicker: () => 1, clearTicker: () => {},
    })(new Request("http://localhost/api/lobbies/abcdef123/events"), params);
    const reader = response.body.getReader();
    expect(await readFrames(reader, 1)).toEqual([{ status: "started", gameMatchID: "m1" }]);
    expect((await reader.read()).done).toBe(true);
    expect(hub.subscribe).not.toHaveBeenCalled();
  });

  it("answers an unknown lobby with a plain 404, not a stream", async () => {
    const { createLobbyEventsRoute } = await load("app", "api", "lobbies", "[lobbyID]", "events", "handler.js");
    const service = { get: vi.fn(async () => { throw Object.assign(new Error("Lobby not found."), { status: 404 }); }) };
    const response = await createLobbyEventsRoute({ getSessionAccount: signedOut, getService: () => service, getHub: fakeHub })(
      new Request("http://localhost/api/lobbies/abcdef123/events"), params
    );
    expect(response.status).toBe(404);
  });
});
