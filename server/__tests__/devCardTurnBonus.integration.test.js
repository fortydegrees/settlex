import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getFilterPlayerView } from "boardgame.io/src/master/filter-player-view";
import { Master } from "boardgame.io/dist/cjs/master.js";
import { InitializeGame } from "boardgame.io/dist/cjs/internal.js";
import { InMemory } from "boardgame.io/src/server/db/inmemory";
import { buildableEdges } from "@settlehex/game-core";
import { buildArchivedReplayPayload } from "../../lib/server/replays/buildArchivedReplayPayload.js";
import { createCatanGame } from "../../lib/game-runtime/Game.js";
import { analyseArchivedGame } from "../archive/analysis/analyseArchivedGame.js";
import { buildAutoMoveAction } from "../timers/dispatchUtils.js";
import { TimerManager } from "../timers/TimerManager.js";
import { createTimerPubSub } from "../timers/timerPubSub.js";

const MATCH_ID = "dev-card-turn-bonus";
const GAME = {
  ...createCatanGame({ includeDebugMoves: false, includeEffects: false }),
  seed: "dev-card-turn-bonus"
};

const timers = [];

function seedServer(cardType, configure = () => {}) {
  const state = structuredClone(InitializeGame({ game: GAME, numPlayers: 2 }));
  state.ctx.phase = "main";
  state.ctx.currentPlayer = "0";
  state.ctx.playOrderPos = 0;
  state.ctx.activePlayers = { "0": "postRoll" };
  state.G.core.phase = "normal";
  state.G.core.turn.phase = "postRoll";
  state.G.core.turn.currentPlayerId = "0";
  state.G.core.turn.hasRolled = true;
  state.G.core.buildingsByNodeId = { 35: { ownerId: "0", type: "settlement" } };
  const player = state.G.core.playerStateById["0"];
  player.settlementsRemaining = 4;
  if (cardType) {
    player.devCards = [cardType];
    state.G.core.devDeck.splice(state.G.core.devDeck.indexOf(cardType), 1);
  }
  configure(state.G, player, state.ctx);

  const metadata = {
    gameName: GAME.name,
    players: { "0": { id: 0 }, "1": { id: 1 } }
  };
  const db = new InMemory();
  db.createMatch(MATCH_ID, { initialState: state, metadata });
  const move = (type, args, playerID = "0", stateID = db.fetch(MATCH_ID, { state: true }).state._stateID) => master.onUpdate(
    buildAutoMoveAction({ move: type, args, playerID, metadata }),
    stateID,
    MATCH_ID,
    playerID
  );
  const timer = new TimerManager({ dispatch: ({ move: type, playerID }) => move(type, [], playerID) });
  timers.push(timer);
  const pubSub = createTimerPubSub(timer);
  const channel = `MATCH-${MATCH_ID}`;
  const master = new Master(GAME, db, {
    send() {},
    sendAll(payload) { pubSub.publish(channel, payload); }
  });
  timer.onState(MATCH_ID, state);

  return {
    timer,
    state: () => db.fetch(MATCH_ID, { state: true }).state,
    log: () => db.fetch(MATCH_ID, { log: true }).log,
    move,
    placeFreeRoad() {
      const { G } = db.fetch(MATCH_ID, { state: true }).state;
      return move("placeRoadFromDevCard", [buildableEdges(G.core, G.coreTopology, "0", { initialPlacement: false })[0]]);
    },
    publish(state) { pubSub.publish(channel, { type: "update", args: [MATCH_ID, state] }); },
    reconnect() { pubSub.publish(channel, { type: "matchData", args: [MATCH_ID, []] }); },
    snapshot: () => timer.getTimerSnapshot(MATCH_ID),
  };
}

describe("development-card turn bonus through the server", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // Expected invalid-move reports come from the real reducer.
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    for (const timer of timers.splice(0)) timer.deleteMatch(MATCH_ID);
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it.each([
    { name: "card not held", cardType: "knight", heldCard: null },
    {
      name: "card bought this turn", cardType: "knight", heldCard: "knight",
      configure: (_G, player) => { player.devCardsBoughtThisTurn = ["knight"]; }
    },
    {
      name: "a second card in the same turn", cardType: "knight", heldCard: "knight",
      configure: (_G, player) => { player.devCardsPlayedThisTurn = 1; }
    },
    { name: "victory point card", cardType: "victoryPoint", heldCard: "victoryPoint" },
    {
      name: "Road Building with no pieces", cardType: "roadBuilding", heldCard: "roadBuilding",
      configure: (_G, player) => { player.roadsRemaining = 0; }
    },
    {
      name: "Road Building with no legal road", cardType: "roadBuilding", heldCard: "roadBuilding",
      configure: (G) => { G.core.buildingsByNodeId = {}; }
    }
  ])("rejects $name without changing state or awarding time", async ({ cardType, heldCard, configure }) => {
    const server = seedServer(heldCard, configure);
    const before = structuredClone(server.state());
    expect(server.timer.getTurnRemaining(MATCH_ID)).toBe(45000);

    await server.move("playDevCardStart", [cardType]);

    const after = server.state();
    expect(after._stateID).toBe(before._stateID);
    expect(after.G).toEqual(before.G);
    expect(after.ctx).toEqual(before.ctx);
    expect(server.log()).toEqual([]);
    expect(server.timer.getTurnRemaining(MATCH_ID)).toBe(45000);
  });

  it("counts confirmed purchases towards the shared turn bonus cap", async () => {
    const server = seedServer(null, (_, player) => {
      player.resources = Array.from({ length: 4 }, () => ["Sheep", "Wheat", "Ore"]).flat();
    });
    for (const time of [55000, 65000, 75000, 75000]) {
      await server.move("buyDevCard", []);
      expect(server.timer.getTurnRemaining(MATCH_ID)).toBe(time);
    }
    expect(server.state().G.core.playerStateById["0"].devCards).toHaveLength(4);
    expect(server.state().G.core.playerStateById["0"].resources).toEqual([]);
  });

  it("awards time for a valid knight play", async () => {
    const server = seedServer("knight");

    await server.move("playDevCardStart", ["knight"]);

    expect(server.state()._stateID).toBe(1);
    expect(server.state().G.core.playerStateById["0"].devCards).toEqual([]);
    expect(server.state().G.core.playerStateById["0"].knightsPlayed).toBe(1);
    expect(server.state().ctx.activePlayers["0"]).toBe("moveRobber");
    expect(server.timer.getTurnRemaining(MATCH_ID)).toBe(55000);
  });

  it("awards one bonus for a valid choice card and none for a rejected replay", async () => {
    const server = seedServer("yearOfPlenty");

    await server.move("playDevCardStart", ["yearOfPlenty"]);
    expect(server.state().G.devCardPlay.type).toBe("yearOfPlenty");
    expect(server.timer.getTurnRemaining(MATCH_ID)).toBe(55000);
    await server.move("confirmDevCardPlay", [["Wood", "Brick"]]);
    expect(server.state().G.core.playerStateById["0"].devCards).toEqual([]);
    expect(server.state().G.core.playerStateById["0"].resources).toEqual(["Wood", "Brick"]);
    expect(server.state().ctx.activePlayers["0"]).toBe("postRoll");
    expect(server.timer.getTurnRemaining(MATCH_ID)).toBe(55000);

    const before = structuredClone(server.state());
    await server.move("playDevCardStart", ["yearOfPlenty"]);
    expect(server.state()._stateID).toBe(before._stateID);
    expect(server.state().G).toEqual(before.G);
    expect(server.timer.getTurnRemaining(MATCH_ID)).toBe(55000);
  });

  it.each(["monopoly", "yearOfPlenty"])("spends the same clock on %s and the remaining turn", async (card) => {
    const server = seedServer(card);
    vi.advanceTimersByTime(42_000);
    await server.move("playDevCardStart", [card]);
    expect(server.snapshot()).toMatchObject({ kind: "turn", remainingMs: 13_000 });
    vi.advanceTimersByTime(4_000);
    await server.move("confirmDevCardPlay", [card === "monopoly" ? "Ore" : ["Ore", "Wood"]]);
    expect(server.snapshot()).toMatchObject({ kind: "turn", remainingMs: 9_000 });
  });

  it("accepts rapid edits and confirmation for the same play before the next server update arrives", async () => {
    const server = seedServer("yearOfPlenty");
    await server.move("playDevCardStart", ["yearOfPlenty"]);
    const { _stateID, ctx: { turn } } = server.state();
    await server.move("setDevCardSelection", [turn, ["Ore"]], "0", _stateID);
    await server.move("setDevCardSelection", [turn, ["Ore", "Wood"]], "0", _stateID);
    expect(server.state().G.devCardPlay.selection).toEqual(["Ore", "Wood"]);
    await server.move("setDevCardSelection", [turn - 1, ["Brick"]], "0", _stateID);
    await server.move("confirmDevCardSelection", [turn - 1, ["Brick", "Brick"]], "0", _stateID);
    expect(server.state().G.devCardPlay.selection).toEqual(["Ore", "Wood"]);
    await server.move("confirmDevCardSelection", [turn, ["Ore", "Wood"]], "0", _stateID);
    expect(server.state().G.devCardPlay).toBeNull();
    expect(server.state().G.core.playerStateById["0"].resources).toEqual(["Ore", "Wood"]);
    await server.move("setDevCardSelection", [turn, ["Brick"]], "0", _stateID);
    expect(server.state().G.devCardPlay).toBeNull();
  });

  it("scores the card play and confirmation as one replay decision across tentative edits", async () => {
    const server = seedServer("monopoly");
    const initialState = server.state();
    const turn = initialState.ctx.turn;
    await server.move("playDevCardStart", ["monopoly"]);
    await server.move("setDevCardSelection", [turn, ["Ore"]]);
    await server.move("setDevCardSelection", [turn, ["Wood"]]);
    await server.move("confirmDevCardSelection", [turn, "Wood"]);
    const plan = [
      { move: "playDevCardStart", args: ["monopoly"] },
      { move: "confirmDevCardPlay", args: ["Wood"] },
    ];
    const analysis = await analyseArchivedGame({
      archive: { initialState, log: server.log(), finalState: server.state() },
      analyse: async () => ({ value: 0, actions: [{ probability: 1, plannedMoves: plan }] }),
      model: { sha256: "a".repeat(64) },
    });
    expect(analysis.positions).toHaveLength(1);
    expect(analysis.positions[0].played).toMatchObject({ rank: 1 });
  });

  it("replays a forced choice without publishing edits that were put back", async () => {
    const server = seedServer("yearOfPlenty");
    const initialState = server.state();
    const turn = initialState.ctx.turn;
    await server.move("playDevCardStart", ["yearOfPlenty"]);
    await server.move("setDevCardSelection", [turn, ["Ore", "Brick"]]);
    await server.move("setDevCardSelection", [turn, ["Wheat", "Wheat"]]);
    await vi.advanceTimersByTimeAsync(55_010);
    const { frames } = buildArchivedReplayPayload({ initialState, log: server.log(), finalState: server.state() });
    expect(frames.at(-1).state.G.core).toEqual(server.state().G.core);
    const edits = frames.filter((frame) => frame.logEntry?.action.payload.type === "setDevCardSelection");
    expect(edits).toHaveLength(2);
    for (const frame of edits) {
      expect(frame.state.G.devCardPlay).not.toHaveProperty("selection");
      expect(frame.logEntry.action.payload.args).toBeNull();
      expect(frame.state.deltalog[0].action.payload.args).toBeNull();
    }
  });

  it("keeps an unconfirmed Monopoly choice private and uses the latest pick on expiry", async () => {
    const server = seedServer("monopoly", (G) => {
      G.core.playerStateById["1"].resources = ["Ore", "Ore", "Brick"];
    });
    vi.advanceTimersByTime(42_000);
    await server.move("playDevCardStart", ["monopoly"]);
    await server.move("setDevCardSelection", [server.state().ctx.turn, ["Brick"]]);
    vi.advanceTimersByTime(12_000);
    await server.move("setDevCardSelection", [server.state().ctx.turn, ["Ore"]]);
    const state = server.state();
    expect(server.snapshot()).toMatchObject({ kind: "turn", remainingMs: 1000 });
    const sync = (seat) => getFilterPlayerView(GAME)(seat, {
      type: "sync", args: [MATCH_ID, { state, log: server.log() }],
    }).args[1];
    expect(sync("0").state.G.devCardPlay.selection).toEqual(["Ore"]);
    for (const viewer of ["1", null]) {
      const { state: visible, log } = sync(viewer);
      expect(visible.G.devCardPlay.type).toBe("monopoly");
      expect(visible.G.devCardPlay.selection).toBeUndefined();
      const drafts = log.filter((entry) => entry.action.payload.type === "setDevCardSelection");
      expect(drafts).toHaveLength(2);
      expect(drafts.map((entry) => entry.action.payload.args)).toEqual([null, null]);
    }
    await vi.advanceTimersByTimeAsync(1010);
    expect(server.state().G.core.playerStateById["0"].resources).toEqual(["Ore", "Ore"]);
    expect(server.state().ctx.currentPlayer).toBe("1");
  });

  it.each([
    { picks: [["Brick"], ["Brick", "Brick"]], expected: ["Brick", "Brick"] },
    { picks: [["Ore"], ["Ore", "Brick"], ["Ore"]], expected: ["Ore", "Brick"] },
    { picks: [["Ore"], []], expected: null },
  ])("uses the latest legal YoP selection on expiry ($picks)", async ({ picks, expected }) => {
    const server = seedServer("yearOfPlenty", (G) => {
      G.core.bank.resources = ["Ore", "Brick", "Brick"];
    });
    vi.advanceTimersByTime(42_000);
    await server.move("playDevCardStart", ["yearOfPlenty"]);
    for (const cards of picks) await server.move("setDevCardSelection", [server.state().ctx.turn, cards]);
    const latest = server.state();
    expect(latest.G.devCardPlay.selection).toEqual(picks.at(-1));
    await server.move("setDevCardSelection", [server.state().ctx.turn, ["Ore", "Ore"]]);
    await server.move("setDevCardSelection", [server.state().ctx.turn, ["Sheep"]], "1");
    expect(server.state()._stateID).toBe(latest._stateID);
    await vi.advanceTimersByTimeAsync(13_010);
    const { G, ctx } = server.state();
    const received = G.core.playerStateById["0"].resources;
    if (expected) expect(received).toEqual(expected);
    expect(received).toHaveLength(2);
    expect([...received, ...G.core.bank.resources].sort()).toEqual(["Brick", "Brick", "Ore"]);
    expect(ctx.currentPlayer).toBe("1");
  });

  it("spends one turn budget across both free roads and the rest of the turn", async () => {
    const server = seedServer("roadBuilding");
    vi.advanceTimersByTime(20_000);
    await server.move("playDevCardStart", ["roadBuilding"]);
    const started = structuredClone(server.state());
    expect(server.snapshot()).toMatchObject({ kind: "turn", stageKey: "main:roadBuilding", remainingMs: 35_000 });

    vi.advanceTimersByTime(12_000);
    expect(server.state().G.devCardPlay.pendingRoads).toBe(2);
    await server.placeFreeRoad();
    expect(server.state().G.devCardPlay.pendingRoads).toBe(1);
    server.publish(started);
    server.reconnect();
    server.timer.onState(MATCH_ID, started, server.log().slice(0, 1));
    expect(server.snapshot()).toMatchObject({ kind: "turn", remainingMs: 23_000 });

    vi.advanceTimersByTime(16_000);
    await server.placeFreeRoad();
    expect(server.state().G.devCardPlay).toBeNull();
    expect(server.snapshot()).toMatchObject({ kind: "turn", stageKey: "main:postRoll", remainingMs: 7_000 });
    server.timer.onState(MATCH_ID, started, server.log().slice(0, 1));
    expect(server.snapshot()).toMatchObject({ kind: "turn", stageKey: "main:postRoll", remainingMs: 7_000 });
  });

  it("finishes both free roads on expiry and hands off to the next turn", async () => {
    const server = seedServer("roadBuilding");
    vi.advanceTimersByTime(42_000);
    await server.move("playDevCardStart", ["roadBuilding"]);

    await vi.advanceTimersByTimeAsync(12_999);
    expect(server.state().G.devCardPlay.pendingRoads).toBe(2);
    await vi.advanceTimersByTimeAsync(10);

    expect(server.state().G.devCardPlay).toBeNull();
    expect(server.state().ctx.currentPlayer).toBe("1");
    expect(server.state().G.gameLog.filter((entry) => entry.type === "build:road" && entry.forced)).toHaveLength(2);
    expect(server.snapshot()).toMatchObject({ kind: "stage", stageKey: "main:preRoll" });
  });

  it.each(["roadBuilding", "monopoly", "yearOfPlenty"])("draws on the same turn budget for %s before rolling", async (card) => {
    const server = seedServer(card, (G, _player, ctx) => {
      ctx.activePlayers["0"] = "preRoll";
      G.core.turn.phase = "preRoll";
      G.core.turn.hasRolled = false;
    });
    await server.move("playDevCardStart", [card]);
    expect(server.snapshot()).toMatchObject({ kind: "turn", remainingMs: 55_000 });
    vi.advanceTimersByTime(8_000);
    if (card === "roadBuilding") await server.placeFreeRoad();
    vi.advanceTimersByTime(2_000);
    if (card === "roadBuilding") await server.placeFreeRoad();
    else await server.move("confirmDevCardSelection", [server.state().ctx.turn, card === "monopoly" ? "Ore" : ["Wood", "Brick"]]);
    expect(server.snapshot()).toMatchObject({ kind: "stage", stageKey: "main:preRoll", remainingMs: 5_000 });
    expect(server.timer.getTurnRemaining(MATCH_ID)).toBe(45_000);
    await server.move("rollDice", []);
    expect(server.snapshot()).toMatchObject({ kind: "turn", stageKey: "main:postRoll", remainingMs: 45_000 });
  });

  it.each(["roadBuilding", "yearOfPlenty", "monopoly"])("leaves %s untimed when the match clock is off", async (card) => {
    const server = seedServer(card, (G) => {
      G.gameSettings = { ...G.gameSettings, turnTimer: "off" };
    });
    await server.move("playDevCardStart", [card]);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(server.state().G.devCardPlay.type).toBe(card);
    expect(server.snapshot()).toBeNull();
  });
});
