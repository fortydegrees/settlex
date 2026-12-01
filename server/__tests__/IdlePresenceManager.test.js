import { describe, expect, it, vi } from "vitest";
import { IdlePresenceManager } from "../presence/IdlePresenceManager";
import { Client } from "boardgame.io/dist/cjs/client.js";
import { Catan } from "../../lib/game-runtime/Game";
import { createTimerPubSub } from "../timers/timerPubSub";
import { getActiveIdleStateByPlayerId, readIdlePresenceSnapshot } from "../../app/_features/matches/presence/idlePresence";

const createState = ({
  currentPlayer = "0",
  turn = 1,
  phase = "main",
  activeStage = "postRoll",
  gameLogSeq = 3,
  core = {}
} = {}) => ({
  G: {
    core: {
      players: ["0", "1"],
      gameOver: null,
      ...core
    },
    gameLogSeq
  },
  ctx: {
    phase,
    currentPlayer,
    activePlayers:
      phase === "main"
        ? { [currentPlayer]: activeStage }
        : { [currentPlayer]: activeStage },
    turn,
    gameover: undefined
  }
});

const moveEntry = (type, playerID) => ({
  action: {
    type: "MAKE_MOVE",
    payload: {
      type,
      playerID: String(playerID)
    }
  }
});

const createMatchData = ({ connected0 = true, connected1 = true } = {}) => [
  { id: "0", name: "Alice", isConnected: connected0 },
  { id: "1", name: "Bren", isConnected: connected1 }
];

const simulateAutoResolvedTurn = ({
  manager,
  matchID,
  playerID,
  startTurn,
  gameLogSeq = 3
}) => {
  const nextPlayerId = playerID === "0" ? "1" : "0";

  manager.onState(
    matchID,
    createState({
      currentPlayer: playerID,
      turn: startTurn,
      gameLogSeq
    })
  );
  manager.onState(
    matchID,
    createState({
      currentPlayer: playerID,
      turn: startTurn,
      gameLogSeq
    }),
    [moveEntry("autoRoll", playerID)]
  );
  manager.onState(
    matchID,
    createState({
      currentPlayer: nextPlayerId,
      turn: startTurn + 1,
      gameLogSeq
    }),
    [moveEntry("autoEndTurn", playerID)]
  );
};

describe("IdlePresenceManager", () => {
  it("keeps the original forfeit deadline through further automatic turns", () => {
    vi.useFakeTimers();
    try {
      const dispatch = vi.fn();
      const manager = new IdlePresenceManager({ dispatch, idleStrikeThreshold: 1, idleTimeoutMs: 60_000 });
      simulateAutoResolvedTurn({ manager, matchID: "idle", playerID: "1", startTurn: 4 });
      vi.advanceTimersByTime(50_000);
      simulateAutoResolvedTurn({ manager, matchID: "idle", playerID: "1", startTurn: 6 });
      vi.advanceTimersByTime(10_000);
      expect(dispatch).toHaveBeenCalledWith({ matchID: "idle", move: "resolveIdleForfeit", playerID: "1" });
    } finally {
      vi.useRealTimers();
    }
  });
  it("counts an idle strike after a fully auto-resolved normal turn", () => {
    const manager = new IdlePresenceManager({
      dispatch: vi.fn(),
      idleStrikeThreshold: 2,
      idleTimeoutMs: 60_000
    });

    simulateAutoResolvedTurn({
      manager,
      matchID: "match-1",
      playerID: "1",
      startTurn: 4
    });

    const snapshot = manager.getSnapshot("match-1");
    expect(snapshot.activeIdlePlayerId).toBe(null);
    expect(snapshot.statusByPlayerId["1"]).toMatchObject({
      status: "connected",
      idleStrikeCount: 1
    });
    expect(snapshot.events).toEqual([]);
  });

  it("does not count setup or placement auto-moves as idle strikes", () => {
    const manager = new IdlePresenceManager({
      dispatch: vi.fn(),
      idleStrikeThreshold: 2,
      idleTimeoutMs: 60_000
    });

    manager.onState(
      "match-2",
      createState({
        phase: "placement",
        currentPlayer: "1",
        activeStage: "settlement",
        turn: 1
      })
    );
    manager.onState(
      "match-2",
      createState({
        phase: "placement",
        currentPlayer: "0",
        activeStage: "road",
        turn: 2
      }),
      [moveEntry("autoPlaceSettlement", "1")]
    );

    const snapshot = manager.getSnapshot("match-2");
    expect(snapshot.activeIdlePlayerId).toBe(null);
    expect(snapshot.statusByPlayerId["1"]?.idleStrikeCount ?? 0).toBe(0);
  });

  it("resets idle strikes after a genuine human-authored move", () => {
    const manager = new IdlePresenceManager({
      dispatch: vi.fn(),
      idleStrikeThreshold: 2,
      idleTimeoutMs: 60_000
    });

    simulateAutoResolvedTurn({
      manager,
      matchID: "match-3",
      playerID: "1",
      startTurn: 4
    });

    manager.onState(
      "match-3",
      createState({
        currentPlayer: "1",
        turn: 6
      })
    );
    manager.onState(
      "match-3",
      createState({
        currentPlayer: "1",
        turn: 6
      }),
      [moveEntry("rollDice", "1")]
    );
    manager.onState(
      "match-3",
      createState({
        currentPlayer: "0",
        turn: 7
      }),
      [moveEntry("endTurn", "1")]
    );

    const snapshot = manager.getSnapshot("match-3");
    expect(snapshot.activeIdlePlayerId).toBe(null);
    expect(snapshot.statusByPlayerId["1"]).toMatchObject({
      status: "connected",
      idleStrikeCount: 0
    });
  });

  it("starts idle grace after two consecutive fully auto-resolved normal turns", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-04-03T09:00:00Z"));

    const manager = new IdlePresenceManager({
      dispatch: vi.fn(),
      idleStrikeThreshold: 2,
      idleTimeoutMs: 60_000
    });

    simulateAutoResolvedTurn({
      manager,
      matchID: "match-4",
      playerID: "1",
      startTurn: 4,
      gameLogSeq: 9
    });
    simulateAutoResolvedTurn({
      manager,
      matchID: "match-4",
      playerID: "1",
      startTurn: 6,
      gameLogSeq: 9
    });

    const snapshot = manager.getSnapshot("match-4");
    expect(snapshot.activeIdlePlayerId).toBe("1");
    expect(snapshot.statusByPlayerId["1"]).toMatchObject({
      status: "idle",
      idleStrikeCount: 2
    });
    expect(snapshot.events.at(-1)).toMatchObject({
      type: "server:idle",
      playerId: "1",
      afterGameLogSeq: 9
    });

    vi.useRealTimers();
  });

  it.each([
    { label: "a submitted discard", move: "discardResources", playerID: "1", clearsIdle: true },
    { label: "an automatic discard", move: "autoDiscard", playerID: "1", clearsIdle: false },
    { label: "another player's discard", move: "discardResources", playerID: "0", clearsIdle: false },
    { label: "an update without an accepted move", move: null, playerID: "1", clearsIdle: false }
  ])("handles $label during someone else's turn without misattributing activity", ({ move, playerID, clearsIdle }) => {
    vi.useFakeTimers();
    try {
      const dispatch = vi.fn();
      const manager = new IdlePresenceManager({ dispatch });
      for (const startTurn of [4, 6]) {
        simulateAutoResolvedTurn({ manager, matchID: "discard-idle", playerID: "1", startTurn });
      }
      expect(manager.getSnapshot("discard-idle").activeIdlePlayerId).toBe("1");

      manager.onState("discard-idle", createState({ currentPlayer: "0", turn: 7 }),
        move ? [moveEntry(move, playerID)] : []);

      const snapshot = manager.getSnapshot("discard-idle");
      expect(snapshot.activeIdlePlayerId).toBe(clearsIdle ? null : "1");
      expect(snapshot.statusByPlayerId["1"].idleStrikeCount).toBe(clearsIdle ? 0 : 2);
      if (clearsIdle) expect(snapshot.deadlineAtMs).toBeNull();

      // An out-of-turn discard must not make the roller's automatic turn look human.
      if (clearsIdle) {
        manager.onState("discard-idle", createState({ currentPlayer: "0", turn: 7 }),
          [moveEntry("autoRoll", "0")]);
        manager.onState("discard-idle", createState({ currentPlayer: "1", turn: 8 }),
          [moveEntry("autoEndTurn", "0")]);
        expect(manager.getSnapshot("discard-idle").statusByPlayerId["0"].idleStrikeCount).toBe(1);
      }

      vi.advanceTimersByTime(60_000);
      if (clearsIdle) expect(dispatch).not.toHaveBeenCalled();
      else expect(dispatch).toHaveBeenCalledWith({
        matchID: "discard-idle", move: "resolveIdleForfeit", playerID: "1"
      });
      manager.deleteMatch("discard-idle");
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    { label: "accepted", resources: ["Wood", "Wood", "Brick", "Brick"], clearsIdle: true },
    { label: "rejected", resources: ["Wood", "Wood", "Brick"], clearsIdle: false }
  ])("publishes the correct idle prompt state after an $label out-of-turn discard", ({ resources, clearsIdle }) => {
    vi.useFakeTimers();
    const manager = new IdlePresenceManager({ idleStrikeThreshold: 1 });
    const client = Client({ game: Catan, playerID: "1" });
    try {
      simulateAutoResolvedTurn({ manager, matchID: "real-discard", playerID: "1", startTurn: 6 });
      const pubSub = createTimerPubSub({
        onState() {}, getTimerSnapshot: () => null
      }, { idleManager: manager });
      let receivedState;
      pubSub.subscribe("MATCH-real-discard", payload => { receivedState = payload.args[1]; });

      const state = JSON.parse(JSON.stringify(client.getState()));
      Object.assign(state.ctx, {
        phase: "main", currentPlayer: "0", turn: 7,
        playOrder: ["0", "1"], playOrderPos: 0,
        activePlayers: { "0": null, "1": "robberDiscard" }
      });
      state.G.core.phase = "normal";
      Object.assign(state.G.core.turn, {
        currentPlayerId: "0", phase: "robberDiscard", hasRolled: true,
        pendingDiscards: ["1"]
      });
      state.G.core.playerStateById["1"].resources = [
        "Wood", "Wood", "Brick", "Brick", "Sheep", "Wheat", "Ore", "Ore"
      ];
      client.store.dispatch({ type: "SYNC", state });
      pubSub.publish("MATCH-real-discard", { type: "update", args: ["real-discard", client.getState()] });
      const activeIdlePlayers = () => getActiveIdleStateByPlayerId(
        readIdlePresenceSnapshot(receivedState.idlePresence, receivedState.idleServerTimeMs)
      );
      expect(activeIdlePlayers()["1"].status).toBe("idle");

      client.moves.discardResources(resources);
      const after = client.getState();
      expect(after.G.core.playerStateById["1"].resources).toHaveLength(clearsIdle ? 4 : 8);
      pubSub.publish("MATCH-real-discard", { type: "update", args: ["real-discard", after] });
      if (clearsIdle) {
        expect(activeIdlePlayers()).toEqual({});
        expect(receivedState.idlePresence.deadlineAtMs).toBeNull();
      } else {
        expect(activeIdlePlayers()["1"].status).toBe("idle");
      }
    } finally {
      client.stop();
      manager.deleteMatch("real-discard");
      vi.useRealTimers();
    }
  });

  it("acknowledges idle grace by clearing the active window and strikes", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-04-03T09:00:00Z"));

    const manager = new IdlePresenceManager({
      dispatch: vi.fn(),
      idleStrikeThreshold: 2,
      idleTimeoutMs: 60_000
    });

    simulateAutoResolvedTurn({
      manager,
      matchID: "match-5",
      playerID: "1",
      startTurn: 4
    });
    simulateAutoResolvedTurn({
      manager,
      matchID: "match-5",
      playerID: "1",
      startTurn: 6
    });

    expect(manager.acknowledge("match-5", "1")).toBe(true);

    const snapshot = manager.getSnapshot("match-5");
    expect(snapshot.activeIdlePlayerId).toBe(null);
    expect(snapshot.statusByPlayerId["1"]).toMatchObject({
      status: "connected",
      idleStrikeCount: 0
    });
    expect(snapshot.events.at(-1)).toMatchObject({
      type: "server:idleAck",
      playerId: "1"
    });

    vi.useRealTimers();
  });

  it("dispatches an AFK forfeit when the idle grace window expires", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-04-03T09:00:00Z"));

    const dispatch = vi.fn();
    const manager = new IdlePresenceManager({
      dispatch,
      idleStrikeThreshold: 2,
      idleTimeoutMs: 60_000
    });

    simulateAutoResolvedTurn({
      manager,
      matchID: "match-6",
      playerID: "1",
      startTurn: 4,
      gameLogSeq: 11
    });
    simulateAutoResolvedTurn({
      manager,
      matchID: "match-6",
      playerID: "1",
      startTurn: 6,
      gameLogSeq: 11
    });

    vi.advanceTimersByTime(59_999);
    expect(dispatch).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(dispatch).toHaveBeenCalledWith({
      matchID: "match-6",
      move: "resolveIdleForfeit",
      playerID: "1"
    });

    const snapshot = manager.getSnapshot("match-6");
    expect(snapshot.events.at(-1)).toMatchObject({
      type: "server:idleForfeit",
      playerId: "1",
      afterGameLogSeq: 11
    });

    vi.useRealTimers();
  });

  it("deleteMatch clears pending idle forfeit timers and record state", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-04-03T09:00:00Z"));

    const dispatch = vi.fn();
    const manager = new IdlePresenceManager({
      dispatch,
      idleStrikeThreshold: 2,
      idleTimeoutMs: 60_000
    });

    simulateAutoResolvedTurn({
      manager,
      matchID: "match-delete",
      playerID: "1",
      startTurn: 4
    });
    simulateAutoResolvedTurn({
      manager,
      matchID: "match-delete",
      playerID: "1",
      startTurn: 6
    });

    manager.deleteMatch("match-delete");
    vi.advanceTimersByTime(60_000);

    expect(dispatch).not.toHaveBeenCalled();
    expect(manager.matches.has("match-delete")).toBe(false);

    vi.useRealTimers();
  });

  it("clears active idle state when the player later disconnects for real", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-04-03T09:00:00Z"));

    const manager = new IdlePresenceManager({
      dispatch: vi.fn(),
      idleStrikeThreshold: 2,
      idleTimeoutMs: 60_000
    });

    manager.onMatchData("match-7", createMatchData());
    simulateAutoResolvedTurn({
      manager,
      matchID: "match-7",
      playerID: "1",
      startTurn: 4
    });
    simulateAutoResolvedTurn({
      manager,
      matchID: "match-7",
      playerID: "1",
      startTurn: 6
    });

    manager.onMatchData("match-7", createMatchData({ connected1: false }));

    const snapshot = manager.getSnapshot("match-7");
    expect(snapshot.activeIdlePlayerId).toBe(null);
    expect(snapshot.statusByPlayerId["1"]).toMatchObject({
      status: "connected",
      idleStrikeCount: 0
    });

    vi.useRealTimers();
  });
});
