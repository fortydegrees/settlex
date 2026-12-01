import { describe, expect, it, vi } from "vitest";
import { LlmBotManager } from "../bots/llm/LlmBotManager.js";

const choices = [
  { label: "Build at 0", move: "placeSettlement", args: ["0"] },
  { label: "Build at 1", move: "placeSettlement", args: ["1"] }
];
const decision = {
  board: { tiles: [{ id: "0", number: 6 }] },
  position: { stage: "setup:settlement1" },
  choices
};
const config = {
  key: "llm-openai", provider: "openai", model: "gpt-6-luna", apiKey: "fixture-secret"
};
const accepted = { choiceID: "A2", usage: { inputTokens: 31, outputTokens: 5 } };
const state = (id) => ({ _stateID: id, G: { secret: "raw game state" } });

function harness(overrides = {}) {
  const logger = { info: vi.fn() };
  const buildDecision = vi.fn(() => decision);
  const getConfig = vi.fn(() => config);
  const requestChoice = vi.fn(async () => accepted);
  const manager = new LlmBotManager({
    logger,
    buildDecision,
    getConfig,
    requestChoice,
    ...overrides
  });
  const choose = (id = 0, matchID = "match-1", playerID = "1") =>
    manager.chooseMoves(state(id), playerID, matchID, config.key);
  const chooseApplied = async (id) => {
    const moves = await choose(id);
    manager.confirmMoveApplied("match-1", "1", id, moves[0]);
    return moves;
  };
  return { manager, logger, buildDecision, getConfig, requestChoice, choose, chooseApplied };
}

describe("LlmBotManager", () => {
  it("passes the exhibition style to inference only for the configured seat", async () => {
    const { choose, requestChoice } = harness({ getConfig: () => ({ ...config, tableTalkStyle: "exhibition" }) });
    await choose();
    expect(requestChoice.mock.calls[0][1].tableTalkStyle).toBe("exhibition");
  });

  it("delivers public human chat at the next decision and skips already-read messages", async () => {
    const getTableChat = vi.fn((matchID, after) => after === 0
      ? { messages: [{ actorId: "0", text: "Keep off my ore." }], lastSeq: 6 }
      : { messages: [], lastSeq: after });
    const { choose, chooseApplied, requestChoice } = harness({ getTableChat });
    await chooseApplied(1);
    await choose(2);
    expect(requestChoice.mock.calls[0][1].position.tableChat).toEqual([{ actorId: "0", text: "Keep off my ore." }]);
    expect(requestChoice.mock.calls[1][1].position.tableChat).toBeUndefined();
    expect(getTableChat.mock.calls.map(([id, after]) => [id, after])).toEqual([["match-1", 0], ["match-1", 6]]);
  });

  it("reserves an equal request allowance for each hosted seat within the match cap", async () => {
    const { manager, requestChoice } = harness({ maxRequestsPerMatch: 4 });
    const chooseSeat = (seat, revision) =>
      manager.chooseMoves(state(revision), seat, "paired", config.key, 2);
    await chooseSeat("0", 1);
    await chooseSeat("0", 2);
    await expect(chooseSeat("0", 3)).rejects.toMatchObject({ code: "request-limit" });
    await chooseSeat("1", 4);
    await chooseSeat("1", 5);
    expect(requestChoice).toHaveBeenCalledTimes(4);
  });

  it("returns no move when the seat has no legal choice and skips inference", async () => {
    const { buildDecision, requestChoice, choose } = harness();
    buildDecision.mockReturnValue({ ...decision, choices: [] });
    await expect(choose()).resolves.toEqual([]);
    expect(requestChoice).not.toHaveBeenCalled();
  });

  it("selects a forced move without looking up provider config or using budget", async () => {
    const { buildDecision, getConfig, requestChoice, choose } = harness();
    buildDecision.mockReturnValue({ ...decision, choices: [choices[0]] });
    await expect(choose()).resolves.toEqual([{ move: "placeSettlement", args: ["0"] }]);
    expect(getConfig).not.toHaveBeenCalled();
    expect(requestChoice).not.toHaveBeenCalled();
  });

  it("projects only display choices and dispatches the server mapping for the selected ID", async () => {
    const { logger, buildDecision, requestChoice, choose } = harness({ protocol: "settlehex-duel/6" });
    await expect(choose()).resolves.toEqual([{ move: "placeSettlement", args: ["1"] }]);
    expect(buildDecision).toHaveBeenCalledWith(state(0), "1");
    expect(requestChoice.mock.calls[0][1]).toEqual({
      board: decision.board,
      position: decision.position,
      choices: [{ id: "A1", label: "Build at 0" }, { id: "A2", label: "Build at 1" }]
    });
    expect(logger.info).toHaveBeenCalledWith(expect.any(String), {
      matchID: "match-1", playerID: "1", stateID: 0, request: 1, botKey: config.key, protocol: "settlehex-duel/6",
      inputTokens: 31, outputTokens: 5
    });
    expect(JSON.stringify(logger.info.mock.calls)).not.toContain("fixture-secret");
    expect(JSON.stringify(logger.info.mock.calls)).not.toContain("Build at 1");
  });

  it("retains, replaces, and clears notes only for the acting match seat", async () => {
    const { choose, chooseApplied, requestChoice, logger } = harness();
    const marker = "private marker: compete for longest road";
    requestChoice
      .mockResolvedValueOnce({ ...accepted, privateNote: marker, tableTalk: " Good luck! " })
      .mockResolvedValueOnce({ ...accepted, privateNote: null })
      .mockResolvedValueOnce({ ...accepted, privateNote: "" });

    await expect(chooseApplied(1)).resolves.toEqual([{ move: "placeSettlement", args: ["1"], tableTalk: "Good luck!" }]);
    await chooseApplied(2);
    await chooseApplied(3);
    await choose(4);
    await choose(5, "match-1", "0");
    await choose(6, "another-match");

    expect(requestChoice.mock.calls.map(([, input]) => input.position.privateNote))
      .toEqual(["", marker, marker, "", "", ""]);
    expect(JSON.stringify(logger.info.mock.calls)).not.toContain(marker);
  });

  it("selects the protocol by seat even when the two seats use the same model", async () => {
    const { choose, requestChoice } = harness({
      protocol: ({ playerID }) => playerID === "0" ? "settlehex-duel/6" : "settlehex-duel/7"
    });
    requestChoice.mockResolvedValue({ ...accepted, privateNote: "keep", tableTalk: "Good luck!" });
    await expect(choose(1, "same-model", "0")).resolves.toEqual([{ move: "placeSettlement", args: ["1"] }]);
    await expect(choose(1, "same-model", "1")).resolves.toEqual([
      { move: "placeSettlement", args: ["1"], tableTalk: "Good luck!" }
    ]);
    const [baseline, enriched] = requestChoice.mock.calls.map(([, input]) => input);
    expect(baseline.position).toEqual(decision.position);
    expect(enriched).toMatchObject({ protocol: "settlehex-duel/7", position: { privateNote: "" } });
  });

  it("delivers every unread visible event after forced moves and rejected provider choices", async () => {
    const { manager, buildDecision, requestChoice } = harness();
    const gameLog = [];
    const roll = (total, actorId = "0") => ({ type: "roll", actorId, data: { total } });
    const choose = (id, entries) => {
      gameLog.push(...entries);
      const G = { core: { players: ["0", "1"] }, gameLog: [...gameLog] };
      return manager.chooseMoves({ _stateID: id, G }, "0", "long-gap", config.key);
    };
    const heard = { type: "table:talk", actorId: "1", data: { text: "Good luck!", privateNote: "hidden" } };
    const buy = { type: "dev:buy", actorId: "1", data: { cardType: "victoryPoint" } };
    const hidden = { type: "private:state", actorId: "1", data: { hand: ["Ore"] } };

    requestChoice
      .mockResolvedValueOnce({ ...accepted, privateNote: "accepted" })
      .mockResolvedValueOnce({ choiceID: "A99", privateNote: "rejected", tableTalk: "Discard this" });
    const [initialMove] = await choose(1, [hidden, roll(7)]);
    manager.confirmMoveApplied("long-gap", "0", 1, initialMove);
    buildDecision.mockReturnValueOnce({ ...decision, choices: [choices[0]] });
    await choose(2, [heard, hidden, roll(2), buy]);
    await expect(choose(3, Array(29).fill(roll(8)))).rejects.toMatchObject({ code: "illegal-choice" });
    const [nextMove] = await choose(4, [roll(6)]);
    manager.confirmMoveApplied("long-gap", "0", 4, nextMove);
    await choose(5, []);

    const [first, rejected, next, caughtUp] = requestChoice.mock.calls.map(([, input]) => input.position);
    expect(first.newEventsStart).toBe(0);
    expect(first.events.map(({ data }) => data)).toEqual([{ total: 7 }]);
    expect(rejected.events.slice(rejected.newEventsStart)).toHaveLength(32);
    const unread = next.events.slice(next.newEventsStart);
    expect(unread).toHaveLength(33);
    expect(unread.slice(0, 3).map(({ type, data }) => [type, data])).toEqual([
      ["table:talk", { text: "Good luck!" }], ["roll", { total: 2 }], ["dev:buy", {}]
    ]);
    expect(unread.at(-1).data).toEqual({ total: 6 });
    expect(next.privateNote).toBe("accepted");
    expect(caughtUp.events).toHaveLength(24);
    expect(caughtUp.events.slice(caughtUp.newEventsStart)).toEqual([]);
  });

  it("omits nonnumeric usage returned by an adapter", async () => {
    const { logger, requestChoice, choose } = harness();
    requestChoice.mockResolvedValue({
      choiceID: "A2",
      usage: { inputTokens: "private due to upstream bug", outputTokens: 5 }
    });
    await expect(choose()).resolves.toEqual([{ move: "placeSettlement", args: ["1"] }]);
    expect(logger.info).not.toHaveBeenCalled();
  });

  it("rejects invented choices and forward-only move payloads", async () => {
    const { requestChoice, choose } = harness();
    requestChoice.mockResolvedValue({ choiceID: "A99", move: "endGame", args: [] });
    await expect(choose()).rejects.toMatchObject({ code: "illegal-choice" });
  });

  it("returns a sanitized error when the provider key is unavailable", async () => {
    const { getConfig, requestChoice, choose } = harness();
    getConfig.mockReturnValue(null);
    await expect(choose()).rejects.toMatchObject({ code: "config-unavailable" });
    expect(requestChoice).not.toHaveBeenCalled();
  });

  it("shares a request for the same match, actor, and state while pending and after settling", async () => {
    const { requestChoice, choose } = harness();
    let respond;
    requestChoice.mockImplementation(() => new Promise((resolve) => { respond = resolve; }));
    const first = choose();
    const duplicate = choose();
    respond(accepted);
    await expect(duplicate).resolves.toEqual(await first);
    await expect(choose()).resolves.toEqual(await first);
    expect(requestChoice).toHaveBeenCalledTimes(1);
  });

  it("does not start a second request for the same revision if the configured key changes", async () => {
    const { manager, requestChoice, choose } = harness();
    await choose();
    await expect(manager.chooseMoves(state(0), "1", "match-1", "changed-model")).resolves.toEqual([
      { move: "placeSettlement", args: ["1"] }
    ]);
    expect(requestChoice).toHaveBeenCalledTimes(1);
  });

  it("charges failed requests once and sanitizes unexpected exceptions", async () => {
    const { requestChoice, choose } = harness({ maxRequestsPerMatch: 1 });
    requestChoice.mockRejectedValue(new Error("raw secret in provider's error"));
    await expect(choose()).rejects.toMatchObject({ code: "inference-failed" });
    await expect(choose()).rejects.toMatchObject({ code: "inference-failed" });
    await expect(choose(1)).rejects.toMatchObject({ code: "request-limit" });
    await expect(choose(1, "other-match")).rejects.toMatchObject({ code: "inference-failed" });
    expect(requestChoice).toHaveBeenCalledTimes(2);
  });

  it("bounds concurrent requests across matches and reopens capacity on completion", async () => {
    const { requestChoice, choose } = harness({ maxConcurrent: 1 });
    let respond;
    requestChoice.mockImplementationOnce(() => new Promise((resolve) => { respond = resolve; }));
    const first = choose();
    await expect(choose(0, "other-match")).rejects.toMatchObject({ code: "concurrency-limit" });
    respond(accepted);
    await first;
    await expect(choose(1, "other-match")).resolves.toEqual([
      { move: "placeSettlement", args: ["1"] }
    ]);
    expect(requestChoice).toHaveBeenCalledTimes(2);
  });

  it("never spends again on a superseded revision", async () => {
    const { requestChoice, choose } = harness();
    await choose(1);
    await choose(2);
    await expect(choose(1)).rejects.toMatchObject({ code: "stale-state" });
    expect(requestChoice).toHaveBeenCalledTimes(2);
  });

  it("aborts requests for removed matches and discards their result", async () => {
    const { manager, requestChoice, choose } = harness({ maxRequestsPerMatch: 1 });
    let respond;
    requestChoice.mockImplementationOnce(() => new Promise((resolve) => { respond = resolve; }));
    const pending = choose();
    const { signal } = requestChoice.mock.calls[0][2];
    manager.deleteMatch("match-1");
    expect(signal.aborted).toBe(true);
    respond(accepted);
    await expect(pending).rejects.toMatchObject({ code: "cancelled" });
    await expect(choose()).resolves.toEqual([{ move: "placeSettlement", args: ["1"] }]);
  });

  it("aborts pending requests when closed and prevents later inference", async () => {
    const { manager, requestChoice, choose } = harness();
    let respond;
    requestChoice.mockImplementationOnce(() => new Promise((resolve) => { respond = resolve; }));
    const pending = choose();
    const { signal } = requestChoice.mock.calls[0][2];
    manager.close();
    expect(signal.aborted).toBe(true);
    respond(accepted);
    await expect(pending).rejects.toMatchObject({ code: "cancelled" });
    await expect(choose(0, "other-match")).rejects.toMatchObject({ code: "cancelled" });
    expect(requestChoice).toHaveBeenCalledTimes(1);
  });
});
