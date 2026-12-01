import { describe, expect, it, vi } from "vitest";
import { BotManager } from "../bots/BotManager.js";
import { signLlmSeat } from "../../lib/server/bots/llmConfig.js";
import { TimerManager } from "../timers/TimerManager.js";

const botKey = "llm:openai:test-model";
const env = {
  SETTLEHEX_LLM_ACCOUNT_IDS: "david",
  SETTLEHEX_LLM_SEAT_SECRET: "x".repeat(32),
  SETTLEHEX_LLM_OPPONENTS: JSON.stringify([{ model: "test-model", provider: "openai", displayName: "Test" }])
};
const matchID = "example";
const data = {
  botKey, llmOwnerAccountId: "david",
  llmSignature: signLlmSeat({ matchID, botKey, accountId: "david", playerID: "1" }, env)
};
const state = {
  _stateID: 3, ctx: { currentPlayer: "1", turn: 2, phase: "main", activePlayers: { 1: "preRoll" } },
  G: { core: { turn: {} } }
};

describe("hosted LLM seat dispatch", () => {
  it("uses the signed model for its own seat and ignores a mismatched match or seat", async () => {
    const llmManager = { chooseMoves: vi.fn().mockResolvedValue([{ move: "rollDice", args: [] }]) };
    const manager = new BotManager({ llmManager, env });
    manager.syncMatchBots(matchID, { players: { 0: {}, 1: { data } } });
    expect(manager.isBotPlayerForMatch(matchID, "1")).toBe(true);
    await expect(manager.chooseMoves(state, "0", matchID)).resolves.toEqual([]);
    await expect(manager.chooseMoves(state, "1", matchID)).resolves.toEqual([{ move: "rollDice", args: [] }]);
    expect(llmManager.chooseMoves).toHaveBeenCalledWith(state, "1", matchID, botKey, 1);
    manager.syncMatchBotsFromMatchData("elsewhere", [{ id: 1, data }]);
    manager.syncMatchBotsFromMatchData(matchID, [{ id: 0, data }]);
    expect(manager.isBotPlayerForMatch("elsewhere", "1")).toBe(false);
    expect(manager.isBotPlayerForMatch(matchID, "0")).toBe(false);
  });

  it("rechecks the account allowlist before making a paid decision", async () => {
    const llmManager = { chooseMoves: vi.fn() };
    const manager = new BotManager({ llmManager, env: { ...env, SETTLEHEX_LLM_ACCOUNT_IDS: "" }, logger: { warn: vi.fn() } });
    manager.syncMatchBotsFromMatchData(matchID, [{ id: 1, data }]);
    await expect(manager.chooseMoves(state, "1", matchID)).resolves.toEqual([{ move: "autoRoll", args: [] }]);
    expect(llmManager.chooseMoves).not.toHaveBeenCalled();
  });

  it("counts signed hosted seats for the match request budget", async () => {
    const llmManager = { chooseMoves: vi.fn().mockResolvedValue([{ move: "rollDice", args: [] }]) };
    const manager = new BotManager({ llmManager, env });
    const first = { ...data, llmSignature: signLlmSeat({ matchID, botKey, accountId: "david", playerID: "0" }, env) };
    manager.syncMatchBots(matchID, { players: { 0: { data: first }, 1: { data } } });
    await manager.chooseMoves(state, "1", matchID);
    expect(llmManager.chooseMoves).toHaveBeenCalledWith(state, "1", matchID, botKey, 2);
  });

  it("dispatches once when the same live decision is rebroadcast during inference", async () => {
    vi.useFakeTimers();
    const dispatch = vi.fn();
    const timers = new TimerManager({ dispatch, isBotPlayer: () => true, isLlmPlayer: () => true });
    try {
      timers.onState(matchID, state);
      await vi.advanceTimersByTimeAsync(500);
      timers.onState(matchID, state);
      await vi.advanceTimersByTimeAsync(500);
      expect(dispatch).toHaveBeenCalledTimes(1);
      timers.onState(matchID, { ...state, _stateID: 4 });
      await vi.advanceTimersByTimeAsync(500);
      expect(dispatch).toHaveBeenCalledTimes(2);
    } finally {
      timers.deleteMatch(matchID);
      vi.useRealTimers();
    }
  });

  it("extends the active LLM's short stages while keeping the normal human clock", () => {
    const timers = new TimerManager({ dispatch: vi.fn(), isLlmPlayer: ({ playerID }) => playerID === "1" });
    try {
      timers.onState(matchID, state);
      expect(timers.getTimerSnapshot(matchID, state).totalMs).toBe(30000);
      const next = { ...state, ctx: { ...state.ctx, currentPlayer: "0", turn: 3, activePlayers: { 0: "preRoll" } } };
      timers.onState(matchID, next);
      expect(timers.getTimerSnapshot(matchID, next).totalMs).toBe(5000);
    } finally {
      timers.deleteMatch(matchID);
    }
  });
});
