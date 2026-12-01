import { expect, it, vi } from "vitest";
import { CreateGameReducer, InitializeGame } from "boardgame.io/dist/cjs/internal.js";
import { Master } from "boardgame.io/dist/cjs/master.js";
import { ServerCatan, SocketCatan } from "../serverGame.js";
import { BotManager } from "../bots/BotManager.js";
import { LlmBotManager } from "../bots/llm/LlmBotManager.js";
import { buildLlmDecision } from "../bots/llm/decision.js";
import { prepareModelDecision } from "../bots/llm/protocol.js";
import { dispatchMatchUpdate } from "../dispatch/dispatchMatchUpdate.js";
import { appendGameLog } from "../../lib/game-runtime/log/gameLog.js";
import { signLlmSeat } from "../../lib/server/bots/llmConfig.js";

const action = (type, playerID, args = []) => ({ type: "MAKE_MOVE", payload: { type, playerID, args } });
const reduce = CreateGameReducer({ game: ServerCatan, isClient: false });

function opening() {
  let state = InitializeGame({ game: ServerCatan, numPlayers: 2 });
  for (const id of ["0", "1"]) state = reduce(state, action("readyUp", id));
  return state;
}

it("ties a public remark to just the accepted internal move and reproduces it from the persisted action", async () => {
  const initial = opening();
  const playerID = initial.ctx.currentPlayer;
  const node = buildLlmDecision(initial, playerID).opening.sites[0][0];
  let applied;
  const onUpdate = vi.fn(a => { applied = reduce(initial, a); });
  await dispatchMatchUpdate({
    serverInstance: { db: { fetch: () => ({ state: initial, metadata: {} }) }, transport: {} },
    game: ServerCatan, playerID, matchID: "test", move: "autoBot",
    MasterClass: class { onUpdate = onUpdate; },
    botManager: { syncMatchBots() {}, isBotPlayerForMatch: () => true, chooseMoves: () => [
      { move: "placeSettlement", args: [node], tableTalk: "  I like this coast.  " }
    ] }
  });
  const [[submitted]] = onUpdate.mock.calls;
  expect(applied._stateID).toBe(initial._stateID + 1);
  expect(applied.G.gameLog.slice(-2).map(e => e.type)).toEqual(["build:settlement", "table:talk"]);
  expect(applied.G.gameLog.at(-1)).toMatchObject({actorId: playerID, data: { text: "I like this coast." }});
  expect(reduce(initial, structuredClone(submitted)).G.gameLog).toEqual(applied.G.gameLog);
  const socketReduce = CreateGameReducer({ game: SocketCatan, isClient: false });
  expect(socketReduce(initial, submitted)._stateID).toBe(initial._stateID);
  const invalid = action("placeSettlement", playerID, [-1, { settlehexTableTalk: "Never played" }]);
  expect(reduce(initial, invalid).G.gameLog).toEqual(initial.G.gameLog);
});

it.each([0, 600])("carries notes and chat forward only after the authoritative discard applies (%i prior events)", async (priorEvents) => {
  const matchID = "discard-race";
  const botKey = "llm:openai:test-model";
  const accountId = "fixture-owner";
  const env = {
    SETTLEHEX_LLM_ACCOUNT_IDS: accountId,
    SETTLEHEX_LLM_SEAT_SECRET: "x".repeat(32),
    SETTLEHEX_LLM_OPPONENTS: JSON.stringify([{ model: "test-model", provider: "openai", displayName: "Test" }])
  };
  const signature = signLlmSeat({ matchID, botKey, accountId, playerID: "0" }, env);
  const metadata = { players: { 0: { data: { botKey, llmOwnerAccountId: accountId, llmSignature: signature } }, 1: {} } };
  let state = structuredClone(InitializeGame({ game: ServerCatan, numPlayers: 2 }));
  state.ctx.phase = "main";
  state.ctx.currentPlayer = "0";
  state.ctx.activePlayers = { 0: "robberDiscard", 1: "robberDiscard" };
  state.G.core.phase = "normal";
  Object.assign(state.G.core.turn, { phase: "robberDiscard", hasRolled: true, pendingDiscards: ["0", "1"] });
  for (const seat of ["0", "1"]) {
    const resources = ["Wood", "Brick", "Sheep", "Sheep", "Wheat", "Wheat", "Ore", "Ore", "Ore", "Ore"];
    state.G.core.playerStateById[seat].resources = resources;
    for (const resource of resources) state.G.core.bank.resources.splice(state.G.core.bank.resources.indexOf(resource), 1);
  }
  for (let i = 0; i < priorEvents; i++) {
    appendGameLog(state.G, state.ctx, {
      type: "table:talk", actorId: "1", data: { text: `Earlier remark ${i}: ${"🧱".repeat(65)}` }
    });
  }
  const db = {
    type: () => 0,
    fetch: () => ({ state, metadata }),
    setState: (_id, nextState) => { state = nextState; },
    setMetadata() {}
  };
  const publish = vi.fn();
  const serverInstance = { db, transport: { pubSub: { publish } } };
  const humanMaster = new Master(SocketCatan, db, { sendAll() {} });
  const discard = { discardCounts: [1, 1, 2, 0, 1] };
  const getTableChat = (_id, after) => after === 0
    ? { messages: [{ actorId: "1", text: "Save your ore." }], lastSeq: 1 }
    : { messages: [], lastSeq: after };
  const requestChoice = vi.fn()
    .mockImplementationOnce(async () => {
      await humanMaster.onUpdate(action("discardResources", "1", [["Wood", "Brick", "Sheep", "Sheep", "Ore"]]),
        state._stateID, matchID, "1");
      return { ...discard, privateNote: "Missed decision", tableTalk: "Missed remark" };
    })
    .mockResolvedValueOnce({ ...discard, privateNote: "Stored decision", tableTalk: "Accepted remark" })
    .mockResolvedValueOnce({ choiceID: "A1" });
  const llmManager = new LlmBotManager({ getConfig: () => ({ botKey }), requestChoice, getTableChat });
  const botManager = new BotManager({ llmManager, env });
  const dispatch = () => dispatchMatchUpdate({ serverInstance, game: ServerCatan, matchID, move: "autoBot", playerID: "0", botManager });

  await dispatch();
  expect(state.G.core.turn.pendingDiscards).toEqual(["0"]);
  expect(publish).not.toHaveBeenCalled();
  expect(state.G.gameLog.filter(({ type }) => type === "table:talk")).toHaveLength(priorEvents);

  await dispatch();
  const retry = JSON.parse(prepareModelDecision(requestChoice.mock.calls[1][1]).input).position;
  expect(retry.privateNote).toBe("");
  expect(retry.tableChat).toEqual([{ actorId: "1", text: "Save your ore." }]);
  expect(retry.events.slice(retry.newEventsStart)).toContainEqual(expect.objectContaining({ type: "discard", actorId: "1" }));
  if (priorEvents) {
    const omitted = priorEvents + 1 - retry.events.length;
    expect(omitted).toBeGreaterThan(0);
    expect(retry.omittedEvents).toEqual({ total: omitted, unread: omitted });
  } else {
    expect(retry.omittedEvents).toBeUndefined();
  }
  expect(state.G.gameLog.at(-1)).toMatchObject({ type: "table:talk", actorId: "0", data: { text: "Accepted remark" } });

  await dispatch();
  const next = JSON.parse(prepareModelDecision(requestChoice.mock.calls[2][1]).input).position;
  expect(next.privateNote).toBe("Stored decision");
  expect(next.tableChat).toBeUndefined();
  expect(next.omittedEvents).toBeUndefined();
  expect(next.events.slice(next.newEventsStart).map(({ type, actorId }) => [type, actorId])).toEqual([
    ["discard", "0"], ["table:talk", "0"]
  ]);
});
