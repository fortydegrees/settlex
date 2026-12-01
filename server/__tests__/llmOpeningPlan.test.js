import { describe, expect, it, vi } from "vitest";
import { CreateGameReducer, InitializeGame } from "boardgame.io/dist/cjs/internal.js";
import { edgeId } from "@settlehex/game-core";
import { createCatanGame } from "../../lib/game-runtime/Game.js";
import { LlmBotManager } from "../bots/llm/LlmBotManager.js";
import { buildLlmDecision } from "../bots/llm/decision.js";

const game = { ...createCatanGame({ includeDebugMoves: false, includeEffects: false }), seed: "batch-openings" };
const reducer = CreateGameReducer({ game, isClient: false });
const botKey = "llm:openai:fixture";
function play(state, playerID, { move, args }) {
  const next = reducer(state, { type: "MAKE_MOVE", payload: { type: move, args, playerID } });
  expect(next._stateID).toBe(state._stateID + 1);
  return next;
}
function openingState() {
  let state = InitializeGame({ game, numPlayers: 2 });
  for (const id of ["0", "1"]) state = play(state, id, { move: "readyUp", args: [] });
  return state;
}
function placementReply({ board, opening, choices }) {
  if (!opening) return { choiceID: choices.at(-1).id };
  const [first, roads] = opening.sites.at(-1);
  const placements = [{ node: first, roadTo: roads.at(-1) }];
  if (opening.maxPairs === 2) {
    const [second, nextRoads] = opening.sites.find(([id]) => id !== first && !board.edgeIds.includes(edgeId(first, id)));
    placements.push({ node: second, roadTo: nextRoads.at(-1) });
  }
  return { placements };
}
function bot(answer = placementReply) {
  const request = vi.fn(async (_, decision) => answer(decision));
  const manager = new LlmBotManager({ getConfig: () => ({ provider: "openai" }), requestChoice: request });
  const choose = async (state) => {
    const moves = await manager.chooseMoves(state, state.ctx.currentPlayer, "match", botKey);
    expect(moves).toHaveLength(1);
    return moves[0];
  };
  return { manager, request, choose };
}

describe("hosted opening plans", () => {
  it("applies eight individually validated pieces in three provider decisions across the snake", async () => {
    const { request, choose } = bot();
    let state = openingState();
    const counts = [];
    const played = [];
    for (let i = 0; i < 8; i++) {
      const move = await choose(state);
      expect(await choose(state)).toEqual(move);
      played.push(move);
      counts.push(request.mock.calls.length);
      state = play(state, state.ctx.currentPlayer, move);
    }
    expect(counts).toEqual([1, 1, 2, 2, 2, 2, 3, 3]);
    expect(state.ctx.phase).toBe("main");
    const fromModel = request.mock.calls.flatMap(([, decision]) =>
      placementReply(decision).placements.flatMap(({ node, roadTo }) => [
        { move: "placeSettlement", args: [node] },
        { move: "placeRoad", args: [edgeId(node, roadTo)] }
      ])
    );
    expect(played).toEqual(fromModel);
  });

  it("carries the note and all intervening placements across batched moves, and speaks once per decision", async () => {
    const { manager, request, choose } = bot(input => ({
      ...placementReply(input), privateNote: `Road plan for seat ${input.position.self.id}`, tableTalk: "Good luck!"
    }));
    let state = openingState();
    const speeches = [];
    for (let i = 0; i < 8; i++) {
      const move = await choose(state);
      if (move.tableTalk) speeches.push(i);
      const playerID = state.ctx.currentPlayer;
      const next = play(state, playerID, move);
      manager.confirmMoveApplied("match", playerID, state._stateID, move);
      state = next;
    }
    expect(speeches).toEqual([0, 2, 6]);

    const [first, opponent, later] = request.mock.calls.map(([, input]) => input.position);
    expect(first.privateNote).toBe("");
    expect(opponent.privateNote).toBe("");
    expect(later.privateNote).toBe("Road plan for seat 0");
    expect(later.events.slice(later.newEventsStart)
      .filter(({ type }) => type === "build:settlement" || type === "build:road")
      .map(({ actorId, type }) => [actorId, type])).toEqual([
      ["0", "build:settlement"], ["0", "build:road"],
      ["1", "build:settlement"], ["1", "build:road"],
      ["1", "build:settlement"], ["1", "build:road"],
    ]);
  });

  it("replans the road if a timeout settled somewhere else at the expected revision", async () => {
    const state = openingState();
    const { request, choose } = bot();
    const intended = await choose(state);
    const alternative = buildLlmDecision(state, "0").choices.find(c => c.args[0] !== intended.args[0]);
    const interrupted = play(state, "0", alternative);
    const road = await choose(interrupted);
    expect(road.args[0].split(",").map(Number)).toContain(alternative.args[0]);
    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls[1][1].opening).toBeUndefined();
  });

  it("uses a valid first pair and asks again if the second settlement became illegal", async () => {
    let state = openingState();
    const { choose, request } = bot(decision => {
      const reply = placementReply(decision);
      if (reply.placements?.length === 2) reply.placements[1] = reply.placements[0];
      return reply;
    });
    for (let i = 0; i < 6; i++) state = play(state, state.ctx.currentPlayer, await choose(state));
    expect(request.mock.calls.map(([, d]) => d.opening?.maxPairs)).toEqual([1, 2, 1]);
    expect(state.ctx.currentPlayer).toBe("0");
  });

  it("accepts a short plan and asks for the second pair at its actual board position", async () => {
    const { choose, request } = bot(decision => {
      const reply = placementReply(decision);
      return reply.placements ? { placements: reply.placements.slice(0, 1) } : reply;
    });
    let state = openingState();
    for (let i = 0; i < 6; i++) state = play(state, state.ctx.currentPlayer, await choose(state));
    expect(request.mock.calls.map(([, d]) => d.opening?.maxPairs)).toEqual([1, 2, 1]);
  });
});
