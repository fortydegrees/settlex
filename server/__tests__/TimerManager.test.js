import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { TimerManager } from "../timers/TimerManager";

const baseState = (overrides = {}) => ({
  G: { core: {} },
  ctx: {
    phase: "main",
    currentPlayer: "0",
    activePlayers: { "0": "preRoll" },
    turn: 1
  },
  ...overrides
});

describe("TimerManager", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("schedules a stage timer and dispatches auto-roll on expiry", () => {
    const dispatch = vi.fn();
    const manager = new TimerManager({ dispatch });

    manager.onState("match-1", baseState());

    vi.advanceTimersByTime(5000);

    expect(dispatch).toHaveBeenCalledWith({
      matchID: "match-1",
      move: "autoRoll",
      playerID: "0"
    });
  });

  it.each([
    ["postRoll", "autoEndTurn", 45_000],
    ["moveRobber", "autoMoveRobber", 20_000],
  ])("publishes the same %s deadline it enforces", (stage, move, duration) => {
    const dispatch = vi.fn();
    const manager = new TimerManager({ dispatch });
    const startedAt = Date.now();
    manager.onState("timed", baseState({
      ctx: { phase: "main", turn: 1, currentPlayer: "0", activePlayers: { 0: stage } }
    }));

    vi.advanceTimersByTime(duration - 1);
    expect(dispatch).not.toHaveBeenCalled();
    expect(manager.getTimerSnapshot("timed")).toMatchObject({
      deadlineAtMs: startedAt + duration,
      remainingMs: 1,
      turnNumber: 1,
    });

    vi.advanceTimersByTime(1);
    expect(dispatch).toHaveBeenCalledWith({ matchID: "timed", move, playerID: "0" });
  });

  it("keeps a bot's original deadline when presence rebroadcasts the same turn", () => {
    const dispatch = vi.fn();
    const manager = new TimerManager({ dispatch, isBotPlayer: () => true, botMoveDelayMs: 250 });
    const state = baseState({ _stateID: 5 });
    manager.onState("bot", state);
    vi.advanceTimersByTime(200);
    manager.onState("bot", state);
    vi.advanceTimersByTime(50);
    expect(dispatch).toHaveBeenCalledOnce();
    manager.onState("bot", state);
    vi.advanceTimersByTime(250);
    expect(dispatch).toHaveBeenCalledOnce();
  });

  it("starts the next turn with its own budget after a bonus move ends the previous turn", () => {
    const manager = new TimerManager({ dispatch: vi.fn() });
    manager.onState("turns", baseState({ ctx: { phase: "placement", turn: 5, currentPlayer: "1", activePlayers: { 1: "road" } } }));
    manager.onState("turns", baseState({ ctx: { phase: "main", turn: 6, currentPlayer: "0", activePlayers: { 0: "preRoll" } } }), [
      { action: { type: "MAKE_MOVE", payload: { type: "placeRoad", playerID: "1" } } },
    ]);
    manager.onState("turns", baseState({ ctx: { phase: "main", turn: 6, currentPlayer: "0", activePlayers: { 0: "postRoll" } } }));
    expect(manager.getTimerSnapshot("turns").remainingMs).toBe(45_000);
  });

  it("follows the match's turn timer preset", () => {
    const dispatch = vi.fn();
    const manager = new TimerManager({ dispatch });
    const withTimer = (turnTimer, ctx) => baseState({ G: { core: {}, gameSettings: { turnTimer } }, ctx });

    manager.onState("fast", withTimer("fast", { phase: "main", turn: 1, currentPlayer: "0", activePlayers: { 0: "preRoll" } }));
    vi.advanceTimersByTime(2999);
    expect(dispatch).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(dispatch).toHaveBeenCalledWith({ matchID: "fast", move: "autoRoll", playerID: "0" });

    manager.onState("long", withTimer("long", { phase: "main", turn: 1, currentPlayer: "0", activePlayers: { 0: "postRoll" } }));
    expect(manager.getTimerSnapshot("long")).toMatchObject({ kind: "turn", remainingMs: 90_000 });
  });

  it("plays nothing for a player when the match has its timer turned off", () => {
    const dispatch = vi.fn();
    const manager = new TimerManager({ dispatch });
    const off = (ctx) => baseState({ G: { core: {}, gameSettings: { turnTimer: "off" } }, ctx });

    manager.onState("off", off({ phase: "main", turn: 1, currentPlayer: "0", activePlayers: { 0: "preRoll" } }));
    manager.onState("off", off({ phase: "main", turn: 1, currentPlayer: "0", activePlayers: { 0: "postRoll" } }));
    vi.advanceTimersByTime(10 * 60_000);

    expect(dispatch).not.toHaveBeenCalled();
    expect(manager.getTimerSnapshot("off")).toBeNull();
  });

  it("still auto-starts the game when the timer is off", () => {
    const dispatch = vi.fn();
    const manager = new TimerManager({ dispatch });
    manager.onState("off-start", baseState({
      G: { core: {}, gameSettings: { turnTimer: "off" } },
      ctx: { phase: "preGame", turn: 0, currentPlayer: "0", activePlayers: { 0: "waiting" } },
    }));
    vi.advanceTimersByTime(15_000);
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ move: "autoStartGame" }));
  });

  it("auto-places settlement after placement stage timeout", () => {
    const dispatch = vi.fn();
    const manager = new TimerManager({ dispatch });

    manager.onState(
      "match-1",
      baseState({
        ctx: {
          phase: "placement",
          currentPlayer: "0",
          activePlayers: { "0": "settlement" },
          turn: 1
        }
      })
    );

    vi.advanceTimersByTime(60000);

    expect(dispatch).toHaveBeenCalledWith({
      matchID: "match-1",
      move: "autoPlaceSettlement",
      playerID: "0"
    });
  });

  it("auto-places road after placement stage timeout", () => {
    const dispatch = vi.fn();
    const manager = new TimerManager({ dispatch });

    manager.onState(
      "match-1",
      baseState({
        ctx: {
          phase: "placement",
          currentPlayer: "0",
          activePlayers: { "0": "road" },
          turn: 1
        }
      })
    );

    vi.advanceTimersByTime(10000);

    expect(dispatch).toHaveBeenCalledWith({
      matchID: "match-1",
      move: "autoPlaceRoad",
      playerID: "0"
    });
  });

  it("auto-moves robber after timeout", () => {
    const dispatch = vi.fn();
    const manager = new TimerManager({ dispatch });

    manager.onState(
      "match-1",
      baseState({
        ctx: {
          phase: "main",
          currentPlayer: "0",
          activePlayers: { "0": "moveRobber" },
          turn: 1
        }
      })
    );

    vi.advanceTimersByTime(20000);

    expect(dispatch).toHaveBeenCalledWith({
      matchID: "match-1",
      move: "autoMoveRobber",
      playerID: "0"
    });
  });

  it("uses the preset turn clock for a match first observed during Road Building", () => {
    const dispatch = vi.fn();
    const manager = new TimerManager({ dispatch });

    manager.onState("match-1", {
      G: { devCardPlay: { type: "roadBuilding", playerId: "0", pendingRoads: 1 }, gameSettings: { turnTimer: "fast" } },
      ctx: {
        phase: "main",
        currentPlayer: "0",
        activePlayers: { "0": "postRoll" },
        turn: 1
      }
    });

    vi.advanceTimersByTime(34_999);
    expect(dispatch).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);

    expect(dispatch).toHaveBeenCalledWith({
      matchID: "match-1",
      move: "autoPlaceRoadFromDevCard",
      playerID: "0"
    });
  });

  it("keeps the Road Building deadline after the first road is placed and a duplicate update arrives", () => {
    const dispatch = vi.fn();
    const manager = new TimerManager({ dispatch });
    const roadBuildingState = (pendingRoads) => ({
      _stateID: 3 - pendingRoads,
      G: {
        devCardPlay: {
          type: "roadBuilding",
          playerId: "0",
          pendingRoads
        }
      },
      ctx: {
        phase: "main",
        currentPlayer: "0",
        activePlayers: { "0": "roadBuilding" },
        turn: 1
      }
    });

    manager.onState("match-1", roadBuildingState(2));
    vi.advanceTimersByTime(40_000);
    manager.onState("match-1", roadBuildingState(1));

    vi.advanceTimersByTime(14_999);
    manager.onState("match-1", roadBuildingState(1));
    expect(dispatch).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(dispatch).toHaveBeenCalledWith({
      matchID: "match-1",
      move: "autoPlaceRoadFromDevCard",
      playerID: "0"
    });
  });

  it("waits for an expired road placement to finish before dispatching the next one", async () => {
    const makeState = (pendingRoads) => baseState({
      G: { devCardPlay: { type: "roadBuilding", playerId: "0", pendingRoads } },
    });
    let finishFirst;
    const firstWrite = new Promise((resolve) => { finishFirst = resolve; });
    const dispatch = vi.fn().mockImplementationOnce(() => {
      manager.onState("match-1", makeState(1));
      return firstWrite;
    });
    const manager = new TimerManager({ dispatch });
    manager.onState("match-1", makeState(2));

    await vi.advanceTimersByTimeAsync(55_010);
    expect(dispatch).toHaveBeenCalledOnce();
    finishFirst();
    await vi.advanceTimersByTimeAsync(1);
    expect(dispatch).toHaveBeenCalledTimes(2);
    expect(dispatch).toHaveBeenLastCalledWith({
      matchID: "match-1", move: "autoPlaceRoadFromDevCard", playerID: "0",
    });
  });

  it("auto-resolves a forced choice dev card after timeout", () => {
    const dispatch = vi.fn();
    const manager = new TimerManager({ dispatch });

    manager.onState("match-1", {
      G: { devCardPlay: { type: "monopoly", playerId: "0", startedFromStage: "postRoll" } },
      ctx: {
        phase: "main",
        currentPlayer: "0",
        activePlayers: { "0": "devCardChoice" },
        turn: 1
      }
    });

    vi.advanceTimersByTime(54_999);
    expect(dispatch).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);

    expect(dispatch).toHaveBeenCalledWith({
      matchID: "match-1",
      move: "autoResolveDevCard",
      playerID: "0"
    });
    expect(dispatch).not.toHaveBeenCalledWith({
      matchID: "match-1",
      move: "autoEndTurn",
      playerID: "0"
    });
  });

  it("auto-starts preGame after timeout", () => {
    const dispatch = vi.fn();
    const manager = new TimerManager({ dispatch });

    manager.onState("match-1", {
      G: { core: {} },
      ctx: {
        phase: "preGame",
        currentPlayer: "0",
        activePlayers: { all: "waiting" },
        turn: 1
      }
    });

    vi.advanceTimersByTime(15000);

    expect(dispatch).toHaveBeenCalledWith({
      matchID: "match-1",
      move: "autoStartGame",
      playerID: "0"
    });
  });

  it("auto-discards for all pending players even if current player is not active", async () => {
    const dispatch = vi.fn();
    const manager = new TimerManager({ dispatch });

    manager.onState("match-1", {
      G: {
        core: {
          turn: {
            phase: "robberDiscard",
            pendingDiscards: ["1", "2"]
          }
        }
      },
      ctx: {
        phase: "main",
        currentPlayer: "0",
        activePlayers: { "1": "robberDiscard", "2": "robberDiscard" },
        turn: 1
      }
    });

    vi.advanceTimersByTime(20000);
    await vi.runAllTicks();

    expect(dispatch).toHaveBeenCalledWith({
      matchID: "match-1",
      move: "autoDiscard",
      playerID: "1"
    });
    expect(dispatch).toHaveBeenCalledWith({
      matchID: "match-1",
      move: "autoDiscard",
      playerID: "2"
    });
  });

  it("schedules only the first serial discard actor when that seat is a bot", () => {
    const dispatch = vi.fn();
    const manager = new TimerManager({
      dispatch,
      botMoveDelayMs: 250,
      isBotPlayer: ({ playerID }) => ["1", "2"].includes(playerID)
    });

    manager.onState("match-1", {
      _stateID: 9,
      G: {
        core: {
          turn: {
            phase: "robberDiscard",
            pendingDiscards: ["1", "2"]
          }
        }
      },
      ctx: {
        phase: "main",
        currentPlayer: "0",
        activePlayers: { "1": "robberDiscard", "2": "robberDiscard" },
        turn: 1
      }
    });

    vi.advanceTimersByTime(250);

    expect(dispatch).toHaveBeenCalledWith({
      matchID: "match-1",
      move: "autoBot",
      playerID: "1"
    });
    expect(dispatch).not.toHaveBeenCalledWith({
      matchID: "match-1",
      move: "autoBot",
      playerID: "2"
    });
  });

  it("waits for a human who is first in serial discard order", () => {
    const dispatch = vi.fn();
    const manager = new TimerManager({
      dispatch,
      botMoveDelayMs: 250,
      isBotPlayer: ({ playerID }) => playerID === "2"
    });

    manager.onState("match-1", {
      _stateID: 9,
      G: { core: { turn: { phase: "robberDiscard", pendingDiscards: ["1", "2"] } } },
      ctx: {
        phase: "main",
        currentPlayer: "0",
        activePlayers: { "1": "robberDiscard", "2": "robberDiscard" },
        turn: 1
      }
    });

    vi.advanceTimersByTime(250);

    expect(dispatch).not.toHaveBeenCalledWith(
      expect.objectContaining({ move: "autoBot" })
    );
  });

  it("pauses turn timer while stage timer runs, then resumes", () => {
    const dispatch = vi.fn();
    const manager = new TimerManager({ dispatch });

    manager.onState(
      "match-1",
      baseState({
        ctx: {
          phase: "main",
          currentPlayer: "0",
          activePlayers: { "0": "postRoll" },
          turn: 1
        }
      })
    );

    vi.advanceTimersByTime(20000);

    manager.onState("match-1", {
      G: {
        core: {
          turn: {
            phase: "robberDiscard",
            pendingDiscards: ["0"]
          }
        }
      },
      ctx: {
        phase: "main",
        currentPlayer: "0",
        activePlayers: { "0": "robberDiscard" },
        turn: 1
      }
    });

    vi.advanceTimersByTime(20000);
    expect(dispatch).toHaveBeenCalledWith({
      matchID: "match-1",
      move: "autoDiscard",
      playerID: "0"
    });

    manager.onState(
      "match-1",
      baseState({
        ctx: {
          phase: "main",
          currentPlayer: "0",
          activePlayers: { "0": "postRoll" },
          turn: 1
        }
      })
    );

    vi.advanceTimersByTime(25000);
    expect(dispatch).toHaveBeenCalledWith({
      matchID: "match-1",
      move: "autoEndTurn",
      playerID: "0"
    });
  });

  it("publishes a separate robber deadline and resumes the turn with the Knight bonus", () => {
    const manager = new TimerManager({ dispatch: vi.fn() });
    const state = (stage) => baseState({
      ctx: { phase: "main", turn: 1, currentPlayer: "0", activePlayers: { 0: stage } }
    });
    manager.onState("knight", state("postRoll"));
    const originalTurnDeadline = manager.getTimerSnapshot("knight").deadlineAtMs;
    vi.advanceTimersByTime(5_000);

    manager.onState("knight", state("moveRobber"), [
      { action: { type: "MAKE_MOVE", payload: { type: "playDevCardStart", args: ["knight"] } } }
    ]);
    expect(manager.getTimerSnapshot("knight")).toMatchObject({
      stageKey: "main:moveRobber",
      deadlineAtMs: Date.now() + 20_000,
    });

    vi.advanceTimersByTime(7_000);
    manager.onState("knight", state("postRoll"));
    expect(manager.getTimerSnapshot("knight")).toMatchObject({
      stageKey: "main:postRoll",
      deadlineAtMs: originalTurnDeadline + 7_000 + 10_000,
      remainingMs: 50_000,
    });
  });

  it("starts postRoll turn timer immediately after a roll", () => {
    const dispatch = vi.fn();
    const manager = new TimerManager({ dispatch });

    manager.onState(
      "match-1",
      baseState({
        ctx: {
          phase: "main",
          currentPlayer: "0",
          activePlayers: { "0": "postRoll" },
          turn: 1
        }
      }),
      [{ action: { type: "MAKE_MOVE", payload: { type: "rollDice" } } }]
    );

    vi.advanceTimersByTime(45000 - 1);
    expect(dispatch).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(dispatch).toHaveBeenCalledWith({
      matchID: "match-1",
      move: "autoEndTurn",
      playerID: "0"
    });
  });

  it("starts moveRobber stage timer immediately after a roll", () => {
    const dispatch = vi.fn();
    const manager = new TimerManager({ dispatch });

    manager.onState(
      "match-1",
      baseState({
        ctx: {
          phase: "main",
          currentPlayer: "0",
          activePlayers: { "0": "moveRobber" },
          turn: 1
        }
      }),
      [{ action: { type: "MAKE_MOVE", payload: { type: "autoRoll" } } }]
    );

    vi.advanceTimersByTime(20000 - 1);
    expect(dispatch).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(dispatch).toHaveBeenCalledWith({
      matchID: "match-1",
      move: "autoMoveRobber",
      playerID: "0"
    });
  });

  it.each(["roadBuilding", "monopoly", "yearOfPlenty"])("adds the full %s allowance after ordinary bonuses reach the cap", (card) => {
    const dispatch = vi.fn();
    const manager = new TimerManager({ dispatch });

    const turn = baseState({
      ctx: {
        phase: "main",
        currentPlayer: "0",
        activePlayers: { "0": "postRoll" },
        turn: 1
      }
    });
    manager.onState("match-1", turn);
    manager.onState("match-1", turn, Array.from({ length: 4 }, () => ({
      action: { type: "MAKE_MOVE", payload: { type: "placeRoad" } },
    })));

    vi.advanceTimersByTime(20000);

    manager.onState("match-1", {
      G: { devCardPlay: { type: card, playerId: "0", pendingRoads: 1 } },
      ctx: {
        phase: "main",
        currentPlayer: "0",
        activePlayers: { "0": "postRoll" },
        turn: 1
      }
    });

    expect(manager.getTimerSnapshot("match-1")).toMatchObject({ kind: "turn", remainingMs: 65_000 });
  });

  it("adds time for bonus actions up to cap", () => {
    const dispatch = vi.fn();
    const manager = new TimerManager({ dispatch });
    const state = baseState({
      ctx: {
        phase: "main",
        currentPlayer: "0",
        activePlayers: { "0": "postRoll" },
        turn: 1
      }
    });

    manager.onState("match-1", state, [
      { action: { type: "MAKE_MOVE", payload: { type: "maritimeTrade" } } }
    ]);

    expect(manager.getTurnRemaining("match-1")).toBeGreaterThan(45000);
  });

  it("adds bonus time during same-stage postRoll updates", () => {
    const dispatch = vi.fn();
    const manager = new TimerManager({ dispatch });
    const state = baseState({
      ctx: {
        phase: "main",
        currentPlayer: "0",
        activePlayers: { "0": "postRoll" },
        turn: 1
      }
    });

    manager.onState("match-1", state);

    vi.advanceTimersByTime(5000);

    const beforeBonus = manager.getTimerSnapshot("match-1");
    expect(beforeBonus.remainingMs).toBe(40_000);

    manager.onState("match-1", state, [
      { action: { type: "MAKE_MOVE", payload: { type: "maritimeTrade" } } }
    ]);

    expect(manager.getTimerSnapshot("match-1")).toMatchObject({
      remainingMs: 50_000,
      deadlineAtMs: beforeBonus.deadlineAtMs + 10_000,
    });
  });

  it("returns stage timer snapshot when stage timer is active", () => {
    const dispatch = vi.fn();
    const manager = new TimerManager({ dispatch });

    manager.onState(
      "match-1",
      baseState({
        ctx: {
          phase: "placement",
          currentPlayer: "0",
          activePlayers: { "0": "settlement" },
          turn: 1
        }
      })
    );

    const snapshot = manager.getTimerSnapshot("match-1");

    expect(snapshot?.kind).toBe("stage");
    expect(snapshot?.remainingMs).toBeGreaterThan(0);
  });

  it("returns turn timer snapshot when no stage timer is active", () => {
    const dispatch = vi.fn();
    const manager = new TimerManager({ dispatch });

    manager.onState(
      "match-1",
      baseState({
        ctx: {
          phase: "main",
          currentPlayer: "0",
          activePlayers: { "0": "postRoll" },
          turn: 1
        }
      })
    );

    const snapshot = manager.getTimerSnapshot("match-1");

    expect(snapshot?.kind).toBe("turn");
    expect(snapshot?.remainingMs).toBeGreaterThan(0);
  });

  it("clears armed stage timers once the match is over even if stage and turn are unchanged", () => {
    const dispatch = vi.fn();
    const manager = new TimerManager({ dispatch });

    const liveState = baseState({
      G: {
        core: {
          gameOver: null
        }
      },
      ctx: {
        phase: "placement",
        currentPlayer: "0",
        activePlayers: { "0": "road" },
        turn: 1
      }
    });

    manager.onState("match-1", liveState);
    manager.onState("match-1", {
      ...liveState,
      G: {
        core: {
          gameOver: { winnerId: "1", reason: "victoryPoints" }
        }
      },
      ctx: {
        ...liveState.ctx,
        gameover: { winner: "1" }
      }
    });

    vi.advanceTimersByTime(10000);

    expect(dispatch).not.toHaveBeenCalled();
    expect(manager.getTimerSnapshot("match-1")).toBe(null);
  });

  it("deleteMatch clears active turn and bot timers", () => {
    const dispatch = vi.fn();
    const manager = new TimerManager({
      dispatch,
      botMoveDelayMs: 250,
      isBotPlayer: ({ playerID }) => playerID === "1"
    });

    manager.onState(
      "match-cleanup",
      baseState({
        _stateID: 7,
        ctx: {
          phase: "main",
          currentPlayer: "1",
          activePlayers: { "1": "postRoll" },
          turn: 3
        }
      })
    );

    manager.deleteMatch("match-cleanup");
    vi.advanceTimersByTime(45_000);

    expect(dispatch).not.toHaveBeenCalled();
    expect(manager.matches.has("match-cleanup")).toBe(false);
  });

  it("schedules a fast autoBot action for bot-controlled turns", () => {
    const dispatch = vi.fn();
    const manager = new TimerManager({
      dispatch,
      botMoveDelayMs: 250,
      isBotPlayer: ({ playerID }) => playerID === "1"
    });

    manager.onState(
      "match-bot",
      baseState({
        _stateID: 7,
        ctx: {
          phase: "main",
          currentPlayer: "1",
          activePlayers: { "1": "postRoll" },
          turn: 3
        }
      })
    );

    vi.advanceTimersByTime(249);
    expect(dispatch).not.toHaveBeenCalledWith({
      matchID: "match-bot",
      move: "autoBot",
      playerID: "1"
    });

    vi.advanceTimersByTime(1);
    expect(dispatch).toHaveBeenCalledWith({
      matchID: "match-bot",
      move: "autoBot",
      playerID: "1"
    });
  });

  it("re-schedules autoBot when state id changes in same stage and turn", () => {
    const dispatch = vi.fn();
    const manager = new TimerManager({
      dispatch,
      botMoveDelayMs: 250,
      isBotPlayer: ({ playerID }) => playerID === "1"
    });

    manager.onState(
      "match-bot",
      baseState({
        _stateID: 10,
        ctx: {
          phase: "main",
          currentPlayer: "1",
          activePlayers: { "1": "postRoll" },
          turn: 4
        }
      })
    );
    vi.advanceTimersByTime(250);

    manager.onState(
      "match-bot",
      baseState({
        _stateID: 11,
        ctx: {
          phase: "main",
          currentPlayer: "1",
          activePlayers: { "1": "postRoll" },
          turn: 4
        }
      })
    );
    vi.advanceTimersByTime(250);

    const botCalls = dispatch.mock.calls.filter(
      ([payload]) =>
        payload?.matchID === "match-bot" &&
        payload?.move === "autoBot" &&
        payload?.playerID === "1"
    );
    expect(botCalls).toHaveLength(2);
  });

  it("cancels pending autoBot dispatches once the match is over", () => {
    const dispatch = vi.fn();
    const manager = new TimerManager({
      dispatch,
      botMoveDelayMs: 250,
      isBotPlayer: ({ playerID }) => playerID === "1"
    });

    const liveState = baseState({
      _stateID: 7,
      G: {
        core: {
          gameOver: null
        }
      },
      ctx: {
        phase: "main",
        currentPlayer: "1",
        activePlayers: { "1": "postRoll" },
        turn: 3
      }
    });

    manager.onState("match-bot", liveState);
    manager.onState("match-bot", {
      ...liveState,
      G: {
        core: {
          gameOver: { winnerId: "1", reason: "victoryPoints" }
        }
      },
      ctx: {
        ...liveState.ctx,
        gameover: { winner: "1" }
      }
    });

    vi.advanceTimersByTime(250);

    expect(dispatch).not.toHaveBeenCalled();
  });

  it("auto-dispatches pregame autoBot for bot seats even when current player is human", () => {
    const dispatch = vi.fn();
    const manager = new TimerManager({
      dispatch,
      botMoveDelayMs: 250,
      isBotPlayer: ({ playerID }) => playerID === "1"
    });

    manager.onState(
      "match-bot",
      baseState({
        _stateID: 12,
        G: {
          core: {
            players: ["0", "1"]
          },
          preGame: {
            readyByPlayerId: {}
          }
        },
        ctx: {
          phase: "preGame",
          currentPlayer: "0",
          activePlayers: { all: "waiting" },
          turn: 1
        }
      })
    );

    vi.advanceTimersByTime(249);
    expect(dispatch).not.toHaveBeenCalledWith({
      matchID: "match-bot",
      move: "autoBot",
      playerID: "1"
    });

    vi.advanceTimersByTime(1);
    expect(dispatch).toHaveBeenCalledWith({
      matchID: "match-bot",
      move: "autoBot",
      playerID: "1"
    });
  });

});
