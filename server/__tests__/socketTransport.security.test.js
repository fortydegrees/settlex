import http from "node:http";
import { createRequire } from "node:module";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Client } from "boardgame.io/dist/cjs/client.js";
import { InitializeGame, Sync } from "boardgame.io/dist/cjs/internal.js";
import { SocketIO as Multiplayer } from "boardgame.io/dist/cjs/multiplayer.js";
import { Server } from "boardgame.io/dist/cjs/server.js";

// Resolve through the same adapter used by boardgame.io's server. The direct
// boardgame.io -> socket.io dependency can differ from this actual runtime path.
const fromBoardgame = createRequire(require.resolve("boardgame.io/dist/cjs/server.js"));
const fromAdapter = createRequire(fromBoardgame.resolve("koa-socket-2"));
const fromSocketIO = createRequire(fromAdapter.resolve("socket.io"));
const fromEngine = createRequire(fromSocketIO.resolve("engine.io"));
const WebSocket = fromEngine("ws");
const matchID = "socket-security-match";
const game = {
  name: "socket-security",
  setup: () => ({ count: 0, privateByPlayer: { "0": "private-zero", "1": "private-one" } }),
  moves: { increment: ({ G }) => { G.count += 1; } },
  turn: { maxMoves: 1 },
  playerView: ({ G, playerID }) => ({ ...G, privateByPlayer: { [playerID]: G.privateByPlayer[playerID] } })
};

class MemoryStorage extends Sync {
  records = new Map();
  createMatch(id, { initialState, metadata }) {
    this.records.set(id, { state: initialState, initialState, metadata, log: [] });
  }
  fetch(id, opts = {}) {
    const record = this.records.get(id);
    if (!record) return {};
    return Object.fromEntries(Object.keys(opts).filter((key) => opts[key]).map((key) => [key, record[key]]));
  }
  setState(id, state, log = []) {
    const record = this.records.get(id);
    record.state = state;
    record.log.push(...log);
  }
  setMetadata(id, metadata) { this.records.get(id).metadata = metadata; }
}

const request = (url, { method = "GET", headers = {}, body } = {}) => new Promise((resolve, reject) => {
  const req = http.request(url, { method, headers, agent: false }, (res) => {
    let text = "";
    res.setEncoding("utf8");
    res.on("data", (part) => { text += part; });
    res.on("end", () => resolve({ status: res.statusCode, text }));
    res.on("error", reject);
  });
  req.setTimeout(1500, () => req.destroy(new Error("Polling response did not finish")));
  req.on("error", reject);
  req.end(body);
});

const waitFor = async (predicate) => {
  const deadline = Date.now() + 3000;
  while (!predicate()) {
    if (Date.now() >= deadline) throw new Error("Timed out waiting for game state");
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
};

let instance;
let appServer;
let origin;
const clients = [];
const sockets = [];

beforeEach(async () => {
  const db = new MemoryStorage();
  db.createMatch(matchID, {
    initialState: InitializeGame({ game, numPlayers: 2 }),
    metadata: {
      gameName: game.name,
      players: { "0": { id: 0, credentials: "credential-zero" }, "1": { id: 1, credentials: "credential-one" } }
    }
  });
  instance = Server({ games: [game], db, origins: ["*"] });
  appServer = instance.app.server;
  await new Promise((resolve) => appServer.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${appServer.address().port}`;
});

afterEach(async () => {
  clients.splice(0).forEach((client) => client.stop());
  sockets.splice(0).forEach((socket) => socket.terminate());
  if (instance) {
    const closed = new Promise((resolve) => instance.app._io.close(resolve));
    appServer.closeAllConnections();
    await closed;
  }
});

const handshake = async () => {
  const response = await request(`${origin}/socket.io/?EIO=4&transport=polling`);
  expect(response.status).toBe(200);
  expect(response.text.startsWith("0")).toBe(true);
  return JSON.parse(response.text.slice(1)).sid;
};

describe("game transport security and compatibility", () => {
  it("finishes invalid binary polling requests instead of leaking HTTP connections", async () => {
    const sid = await handshake();
    const response = await request(`${origin}/socket.io/?EIO=4&transport=polling&sid=${sid}`, {
      method: "POST",
      headers: { "Content-Type": "application/octet-stream" },
      body: Buffer.from([0])
    });
    expect(response.status).toBe(400);
    // A rejected session must not prevent a subsequent legitimate handshake.
    await handshake();
  });

  it.each(["3", null])("rejects a WebSocket upgrade with mismatched protocol %s", async (protocol) => {
    const sid = await handshake();
    const query = new URLSearchParams({ transport: "websocket", sid });
    if (protocol !== null) query.set("EIO", protocol);
    const status = await new Promise((resolve, reject) => {
      const socket = new WebSocket(`${origin.replace("http:", "ws:")}/socket.io/?${query}`);
      sockets.push(socket);
      const timer = setTimeout(() => { socket.terminate(); reject(new Error("Upgrade was not rejected")); }, 1500);
      socket.once("unexpected-response", (req, res) => {
        clearTimeout(timer);
        resolve(res.statusCode);
        res.resume();
        req.destroy();
      });
      socket.once("open", () => { clearTimeout(timer); reject(new Error("Mismatched upgrade was accepted")); });
      socket.on("error", () => {});
    });
    expect(status).toBe(400);
    await handshake();
  });

  it.each([
    ["polling", { transports: ["polling"], upgrade: false }, "polling"],
    ["websocket", { transports: ["websocket"] }, "websocket"],
    ["polling with upgrade", { transports: ["polling", "websocket"] }, "websocket"]
  ])("preserves authenticated moves, private state and reconnects over %s", async (_name, socketOpts, expectedTransport) => {
    const makeClient = (playerID, credentials) => {
      const client = Client({
        game,
        matchID,
        playerID,
        credentials,
        debug: false,
        multiplayer: Multiplayer({ server: origin, socketOpts: { ...socketOpts, reconnection: false, forceNew: true } })
      });
      clients.push(client);
      client.start();
      return client;
    };
    const zero = makeClient("0", "credential-zero");
    const one = makeClient("1", "credential-one");
    await waitFor(() => zero.getState()?.isConnected && one.getState()?.isConnected);
    await waitFor(() => [zero, one].every((client) => client.transport.socket?.io.engine?.transport?.name === expectedTransport));
    expect(zero.getState().G.privateByPlayer).toEqual({ "0": "private-zero" });
    expect(one.getState().G.privateByPlayer).toEqual({ "1": "private-one" });
    zero.moves.increment();
    await waitFor(() => zero.getState()?.G.count === 1 && one.getState()?.G.count === 1);
    zero.stop();
    await waitFor(() => !zero.getState()?.isConnected);
    zero.start();
    await waitFor(() => zero.getState()?.isConnected && zero.getState()?.G.count === 1);
    await waitFor(() => zero.transport.socket?.io.engine?.transport?.name === expectedTransport);
    one.moves.increment();
    await waitFor(() => zero.getState()?.G.count === 2 && one.getState()?.G.count === 2);
    expect(zero.getState().G.privateByPlayer).toEqual({ "0": "private-zero" });
    expect(one.getState().G.privateByPlayer).toEqual({ "1": "private-one" });
  });
});
