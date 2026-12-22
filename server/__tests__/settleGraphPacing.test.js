import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CreateGameReducer, InitializeGame } from "boardgame.io/dist/cjs/internal.js";
import { buildBotMatchSetupData } from "../../lib/server/matches/botMatch.js";
import { BotManager } from "../bots/BotManager.js";
import { ServerCatan } from "../serverGame.js";
import { TimerManager } from "../timers/TimerManager.js";

function table({ botMoveDelayMs = 450 } = {}) {
  const bots = new BotManager({ botPlayerIds: ["2"] });
  bots.syncMatchBotsFromMatchData("duel", [
    { id: 0, name: "Ada" },
    { id: 1, data: { bot: "settlegraph-v2" } }
  ]);
  const dispatch = vi.fn();
  const timers = new TimerManager({
    dispatch,
    botMoveDelayMs,
    isBotPlayer: ({ matchID, playerID }) => bots.isBotPlayerForMatch(matchID, playerID),
    isSettleGraphPlayer: ({ matchID, playerID }) => bots.isSettleGraphPlayerForMatch(matchID, playerID)
  });
  const expectMoveAfter = (ms, playerID = "1") => {
    vi.advanceTimersByTime(ms - 1);
    expect(dispatch).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(dispatch.mock.calls).toEqual([[{ matchID: "duel", playerID, move: "autoBot" }]]);
    dispatch.mockClear();
  };
  return { timers, dispatch, expectMoveAfter };
}

const mainTurn = (id, stage, effects = {}, playerID = "1") => ({
  _stateID: id,
  ctx: { phase: "main", turn: 6, currentPlayer: playerID, activePlayers: { [playerID]: stage } },
  G: { gameSettings: { turnTimer: "fast" } },
  plugins: { effects: { data: effects } }
});

describe("live SettleGraph pacing", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it("keeps ready-up quick and spaces both halves of the snake opening around the actual effects", () => {
    const { timers, expectMoveAfter, dispatch } = table();
    const game = { ...ServerCatan, seed: "settlegraph-v2-e2e-v1" };
    const reduce = CreateGameReducer({ game, isClient: false });
    let state = InitializeGame({ game, numPlayers: 2, setupData: buildBotMatchSetupData() });
    function play(type, args = [], playerID = state.ctx.currentPlayer) {
      state = reduce(state, { type: "MAKE_MOVE", payload: { type, args, playerID } });
      expect(state.transients?.error).toBeUndefined();
      timers.onState("duel", state, state.deltalog);
    }
    play("readyUp", [], "0");
    expectMoveAfter(450);
    play("readyUp", [], "1");
    play("placeSettlement", [state.G.valids.nodes[0]]);
    play("placeRoad", [state.G.valids.edges[0]]);
    vi.advanceTimersByTime(2000);
    timers.onState("duel", state); // Presence update during the first pause.
    expectMoveAfter(2500);
    play("placeSettlement", [state.G.valids.nodes[0]]);
    expectMoveAfter(1275);
    play("placeRoad", [state.G.valids.edges[0]]);
    expectMoveAfter(2250);
    play("placeSettlement", [state.G.valids.nodes[0]]);
    expectMoveAfter(3960);
    play("placeRoad", [state.G.valids.edges[0]]);
    vi.advanceTimersByTime(3000);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it("lets the roll and payout play once, then spaces moves in the same turn without moving the clock", () => {
    const { timers, expectMoveAfter } = table();
    timers.onState("duel", mainTurn(1, "preRoll"));
    expect(timers.getTimerSnapshot("duel").remainingMs).toBe(3000);
    expectMoveAfter(1050);
    timers.onState("duel", mainTurn(2, "postRoll", {
      duration: 3.5, queue: [{ type: "roll" }, { type: "distributeCardsFromTile" }]
    }));
    const deadline = timers.getTimerSnapshot("duel").deadlineAtMs;
    expectMoveAfter(5250);
    timers.onState("duel", mainTurn(3, "postRoll", { queue: [{ type: "maritimeTrade" }] }));
    expectMoveAfter(2250);
    timers.onState("duel", mainTurn(4, "postRoll", { queue: [{ type: "placePiece" }] }));
    expectMoveAfter(1275);
    expect(timers.getTimerSnapshot("duel").deadlineAtMs).toBe(deadline);
  });

  it("uses the shorter roll pause when there is no resource payout", () => {
    const { timers, expectMoveAfter } = table();
    timers.onState("duel", mainTurn(1, "postRoll", { duration: 1.5, queue: [{ type: "roll" }] }));
    expectMoveAfter(2250);
  });

  it("cancels a pending move when control passes back to a person", () => {
    const { timers, dispatch } = table();
    timers.onState("duel", mainTurn(1, "moveRobber", { duration: 1.5, queue: [{ type: "roll" }] }));
    vi.advanceTimersByTime(900);
    timers.onState("duel", mainTurn(2, "postRoll", {}, "0"));
    vi.advanceTimersByTime(2000);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it("allows the last opening road and a pre-roll steal to settle before rolling", () => {
    const { timers, expectMoveAfter } = table();
    timers.onState("duel", mainTurn(1, "preRoll", {
      duration: 0.64, queue: [{ type: "placePiece", payload: { initialPlacement: true } }]
    }));
    expectMoveAfter(2100);
    timers.onState("duel", mainTurn(2, "moveRobber", { queue: [{ type: "devCardPlayStarted" }] }));
    expectMoveAfter(1800);
    timers.onState("duel", mainTurn(3, "preRoll", {
      queue: [{ type: "robberMove" }, { type: "robberSteal" }, { type: "devCardPlayResolved" }]
    }));
    expectMoveAfter(2475);
  });

  it("leaves time to act when the other player discards just before the shared deadline", () => {
    const { timers, expectMoveAfter } = table();
    const discard = (id, pendingDiscards) => ({
      ...mainTurn(id, "robberDiscard"),
      G: { core: { turn: { phase: "robberDiscard", pendingDiscards } } }
    });
    timers.onState("duel", discard(1, ["0", "1"]));
    vi.advanceTimersByTime(19_400);
    timers.onState("duel", discard(2, ["1"]));
    expectMoveAfter(300);
    expect(timers.getTimerSnapshot("duel").remainingMs).toBe(300);
  });

  it("keeps the configured fixed delay for other bots and supports disabling all waits", () => {
    const { timers, expectMoveAfter } = table();
    timers.onState("duel", mainTurn(1, "postRoll", { duration: 1.5 }, "2"));
    expectMoveAfter(450, "2");
    const immediate = table({ botMoveDelayMs: 0 });
    immediate.timers.onState("duel", mainTurn(1, "postRoll", { duration: 1.5 }));
    vi.advanceTimersByTime(0);
    expect(immediate.dispatch).toHaveBeenCalledOnce();
  });
});
