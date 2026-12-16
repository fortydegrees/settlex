import { createRequire } from "node:module";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Client } from "boardgame.io/dist/cjs/client.js";
import { InitializeGame, Sync } from "boardgame.io/dist/cjs/internal.js";
import { SocketIO as Multiplayer } from "boardgame.io/dist/cjs/multiplayer.js";
import { Server } from "boardgame.io/dist/cjs/server.js";
import { createCatanGame } from "../../lib/game-runtime/Game.js";
import { createReactionChannel } from "../../app/_features/game/reactions/reactionChannel.js";
import { MatchChatStore } from "../chat/MatchChatStore.js";
import { SocketCatan } from "../serverGame.js";
import { isClientCallableMove } from "../transport/clientMovePolicy.js";
import { installGameSocketGuard } from "../transport/gameSocketGuard.js";

const fromBoardgame = createRequire(require.resolve("boardgame.io/dist/cjs/multiplayer.js"));
const { io } = fromBoardgame("socket.io-client");

// What the browser builds: the same rules, without the server's seed.
const clientGame = createCatanGame({
  includeDebugMoves: false,
  includeEffects: true,
  includeServerMoves: false
});
const matchID = "real-game-match";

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

const waitFor = async (predicate, label) => {
  const deadline = Date.now() + 5000;
  while (!predicate()) {
    if (Date.now() >= deadline) throw new Error(`Timed out waiting for ${label}`);
    await new Promise((resolve) => setTimeout(resolve, 15));
  }
};

let db;
let instance;
let appServer;
let origin;
const clients = [];
const sockets = [];
const drops = [];
const rejections = [];
const onRejection = (reason) => rejections.push(reason);

beforeEach(async () => {
  drops.length = 0;
  rejections.length = 0;
  process.on("unhandledRejection", onRejection);
  db = new MemoryStorage();
  db.createMatch(matchID, {
    initialState: InitializeGame({ game: SocketCatan, numPlayers: 2, setupData: { modeId: "duel" } }),
    metadata: {
      gameName: SocketCatan.name,
      players: {
        "0": { id: 0, name: "Ada", credentials: "credential-zero" },
        "1": { id: 1, name: "Bo", credentials: "credential-one" }
      }
    }
  });
  instance = Server({ games: [SocketCatan], db, origins: ["*"] });
  // Wired exactly as server/server.js does it.
  installGameSocketGuard({
    io: instance.app._io,
    gameName: SocketCatan.name,
    isClientMove: isClientCallableMove,
    matchExists: async (id) => Boolean((await db.fetch(id, { metadata: true })).metadata),
    logger: { warn: (message) => drops.push(message) }
  });
  appServer = instance.app.server;
  await new Promise((resolve) => appServer.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${appServer.address().port}`;
});

afterEach(async () => {
  clients.splice(0).forEach((client) => client.stop());
  sockets.splice(0).forEach((socket) => socket.close());
  const closed = new Promise((resolve) => instance.app._io.close(resolve));
  appServer.closeAllConnections();
  await closed;
  process.off("unhandledRejection", onRejection);
});

const stored = () => db.fetch(matchID, { state: true }).state;

const startClient = (playerID, credentials, channel) => {
  const transport = Multiplayer({ server: origin });
  const client = Client({
    game: clientGame, matchID, playerID, credentials, debug: false,
    multiplayer: channel ? channel.wrap(transport) : transport
  });
  clients.push(client);
  client.start();
  return client;
};

describe("game socket guard with the real game", () => {
  it("echoes reactions to the two seats and spectators without a chat entry or game update", async () => {
    const channels = Array.from({ length: 3 }, () => createReactionChannel(matchID));
    const seen = channels.map(channel => {
      const received = [];
      channel.subscribe("0", symbol => received.push(symbol));
      return received;
    });
    const sender = startClient("0", "credential-zero", channels[0]);
    startClient("1", "credential-one", channels[1]);
    startClient(null, undefined, channels[2]);
    await waitFor(() => clients.every(client => client.getState()?.isConnected), "all clients to sync");
    const revision = stored()._stateID;
    sender.sendChatMessage({ reaction: "👍" });
    await waitFor(() => seen.every(reactions => reactions.length), "reaction delivery");
    expect(seen).toEqual([["👍"], ["👍"], ["👍"]]);
    for (const client of clients) expect(client.chatMessages).toEqual([]);
    expect(stored()._stateID).toBe(revision);
    sender.sendChatMessage("👍");
    await waitFor(() => clients.every(client => client.chatMessages.length), "typed emoji");
    for (const client of clients) expect(client.chatMessages.map(row => row.payload)).toEqual(["👍"]);
    expect(drops).toEqual([]);
  });

  it("rejects mixed and unknown reactions, and limits bursts separately from chat", async () => {
    const channel = createReactionChannel(matchID);
    const received = [];
    channel.subscribe("0", symbol => received.push(symbol));
    const sender = startClient("0", "credential-zero");
    const viewer = startClient("1", "credential-one", channel);
    await waitFor(() => sender.getState()?.isConnected && viewer.getState()?.isConnected, "both clients to sync");
    sender.sendChatMessage({ reaction: "🤔" });
    sender.sendChatMessage({ reaction: "👀", message: "extra" });
    for (const reaction of ["👀", "💀", "😂", "🙏"]) sender.sendChatMessage({ reaction });
    for (let i = 0; i < 10; i++) sender.sendChatMessage(String(i));
    await waitFor(() => viewer.chatMessages.length === 10, "independent chat allowance");
    expect(received).toEqual(["👀", "💀", "😂"]);
    expect(drops).toHaveLength(3);
    expect(drops.join(" ")).toContain("reaction rate limit");
  });

  it("requires the credentials of the reacting seat", async () => {
    const channel = createReactionChannel(matchID);
    const received = [];
    channel.subscribe("1", symbol => received.push(symbol));
    const viewer = startClient("0", "credential-zero", channel);
    const sender = startClient("1", "credential-one");
    await waitFor(() => sender.getState()?.isConnected && viewer.getState()?.isConnected, "both clients to sync");
    viewer.transport.sendChatMessage(matchID, { sender: "1", payload: { reaction: "👎" } });
    viewer.sendChatMessage("gg");
    await waitFor(() => sender.chatMessages.length === 1, "the next authenticated message");
    sender.sendChatMessage({ reaction: "👍" });
    await waitFor(() => received.includes("👍"), "the real seat's reaction");
    expect(received).toEqual(["👍"]);
  });

  it("keeps reactions out of archived chat and table talk", () => {
    const archive = new MatchChatStore();
    archive.onChatMessage(matchID, { sender: "0", payload: { reaction: "👍" } });
    expect(archive.getMessages(matchID)).toEqual([]);
    expect(archive.getTableChat(matchID, 0, ["0"])).toEqual({ messages: [], lastSeq: 0 });
    expect(archive.onChatMessage(matchID, { sender: "0", payload: "👍" })).toMatchObject({ seq: 1 });
  });

  it("moderates both chat packet formats before broadcasting, even without client checks", async () => {
    const sender = startClient("0", "credential-zero");
    const viewer = startClient("1", "credential-one");
    await waitFor(() => sender.getState()?.isConnected && viewer.getState()?.isConnected, "both clients to sync");
    sender.sendChatMessage("n1gg3r");
    sender.sendChatMessage({ message: "n.i.g.g.e.r" });
    sender.sendChatMessage("Fucking hell");
    sender.sendChatMessage({ message: "Scunthorpe, you cunt" });
    sender.sendChatMessage("gg");
    await waitFor(() => viewer.chatMessages.some(row => row.payload === "gg"), "chat delivery");
    expect(viewer.chatMessages.map(row => row.payload)).toEqual(["****ing hell", { message: "Scunthorpe, you ****" }, "gg"]);
    expect(drops).toHaveLength(2);
    expect(drops.join(" ")).not.toContain("n1gg3r");
  });

  it("drops the eleventh message in a burst without silencing another connection", async () => {
    const sender = startClient("0", "credential-zero");
    const viewer = startClient("1", "credential-one");
    await waitFor(() => sender.getState()?.isConnected && viewer.getState()?.isConnected, "both clients to sync");
    for (let i = 0; i < 11; i++) sender.sendChatMessage(String(i));
    await waitFor(() => drops.length && viewer.chatMessages.length === 10, "the burst limit");
    expect(drops[0]).toContain("chat rate limit");
    viewer.sendChatMessage("gg");
    await waitFor(() => sender.chatMessages.some(row => row.payload === "gg"), "the other sender's message");
    expect(viewer.chatMessages.some(row => row.payload === "10")).toBe(false);
  });

  it("passes a normal opening untouched: ready up, place a settlement and a road, resign", async () => {
    const seats = { "0": startClient("0", "credential-zero"), "1": startClient("1", "credential-one") };
    await waitFor(() => seats["0"].getState()?.isConnected && seats["1"].getState()?.isConnected, "both clients to sync");

    seats["0"].moves.readyUp();
    await waitFor(() => stored().G.preGame?.readyByPlayerId?.["0"], "seat 0 ready");
    await waitFor(() => seats["1"].getState()?._stateID === stored()._stateID, "seat 1 to receive the ready move");
    seats["1"].moves.readyUp();
    await waitFor(() => stored().ctx.phase === "placement", "placement phase");

    const moverId = stored().ctx.currentPlayer;
    const mover = seats[moverId];
    await waitFor(() => mover.getState()?.G.valids?.nodes?.length > 0, "settlement targets");
    mover.moves.placeSettlement(mover.getState().G.valids.nodes[0]);
    await waitFor(() => Object.keys(stored().G.core.buildingsByNodeId).length === 1, "the settlement");

    await waitFor(() => mover.getState()?.G.valids?.edges?.length > 0, "road targets");
    mover.moves.placeRoad(mover.getState().G.valids.edges[0]);
    await waitFor(() => Object.keys(stored().G.core.roadsByEdgeId ?? {}).length === 1, "the road");

    const resigningId = moverId === "0" ? "1" : "0";
    await waitFor(() => seats[resigningId].getState()?._stateID === stored()._stateID, "the opponent to receive the road");
    seats[resigningId].moves.resign();
    await waitFor(() => stored().G.core.gameOver, "the resignation");

    expect(stored().G.core.gameOver.winnerId).toBe(moverId);
    expect(drops).toEqual([]);
    expect(rejections).toEqual([]);
  });

  it("gives a spectator nothing that reveals the dev deck order or the seed", async () => {
    const { seed } = stored().plugins.random.data;
    const deck = stored().G.core.devDeck;
    const socket = io(`${origin}/${SocketCatan.name}`, { transports: ["websocket"], forceNew: true, reconnection: false });
    sockets.push(socket);
    await new Promise((resolve) => socket.once("connect", resolve));

    const info = await new Promise((resolve) => {
      socket.once("sync", (_id, reply) => resolve(reply));
      socket.emit("sync", matchID, null, undefined);
    });

    expect(deck.length).toBeGreaterThan(0);
    expect("initialState" in info).toBe(false);
    expect(JSON.stringify(info)).not.toContain(seed);
    expect(info.state.G.core.devDeck).not.toEqual(deck);
  });
});
