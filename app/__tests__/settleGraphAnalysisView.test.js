import { describe, expect, it } from "vitest";
import duel from "../_features/dev/fixtures/analysedBotDuel.json";
import { hydrateArchivedReplayPayload } from "../../lib/replays/archivedReplayPayload.js";
import {
  buildSettleGraphAnalysisView,
  describePlan,
  describeRead,
  indexSettleGraphAnalysis,
} from "../_features/replay/settleGraphAnalysisView";

const players = [{ id: "0", name: "Wren" }, { id: "1", name: "Ash" }];

const land = (id, resource, number, nodes) => ({
  type: "Land",
  tile: { id, resource, number, nodes: Object.fromEntries(nodes.map((node, index) => [`N${index}`, node])) },
});
const state = {
  G: {
    tiles: [land(0, "Brick", 6, [1, 2, 3]), land(1, "Ore", 9, [3, 4, 5]), land(2, "Desert", null, [5, 6, 7])],
    coreTopology: { portsByNodeId: { 3: "Any", 7: "Wheat" } },
    core: { buildingsByNodeId: {}, roadsByEdgeId: {}, robberTileId: 2 },
  },
};
const settle = (node) => [{ move: "placeSettlement", args: [node] }];

describe("SettleGraph analysis view", () => {
  it("describes spots by their numbers, best first, with any port", () => {
    expect(describePlan(settle(3), state)).toBe("Settlement on 6 Brick · 9 Ore · 3:1 port");
    expect(describePlan(settle(7), state)).toBe("Settlement on Wheat port");
    expect(describePlan([{ move: "moveRobber", args: [1] }], state)).toBe("Robber to 9 Ore");
    expect(describePlan([{ move: "maritimeTrade", args: [{ give: ["Sheep", "Sheep", "Sheep", "Sheep"], receive: ["Wheat"] }] }], state))
      .toBe("Trade 4 Sheep for Wheat");
    expect(describePlan([{ move: "playDevCardStart", args: ["knight"] }], state)).toBe("Play Knight");
  });

  it("reads the side to move's value as shares for both seats", () => {
    expect(describeRead({ seat: "1", value: 0.6 }, players)).toEqual({
      shares: { 1: 0.8, 0: 0.19999999999999996 }, leaderId: "1", text: "Favours Ash",
    });
    expect(describeRead({ seat: "1", value: -0.3 }, players).text).toBe("Leans Wren");
    expect(describeRead({ seat: "0", value: 0.05 }, players)).toMatchObject({ leaderId: null, text: "Even" });
  });

  it("numbers the top three on the board and rings the move played", () => {
    const position = {
      frameIndex: 4, seat: "1", value: 0.1, legal: 4,
      top: [{ p: 0.5, moves: settle(3) }, { p: 0.3, moves: settle(1) }, { p: 0.15, moves: settle(4) }, { p: 0.05, moves: settle(2) }],
      played: { rank: 4, p: 0.05 },
      spots: { 3: 0.5, 1: 0.3, 4: 0.15, 2: 0.05, 6: 0.001 },
    };
    const view = buildSettleGraphAnalysisView({ position, state, players });

    expect(view.seatName).toBe("Ash");
    expect(view.choices.map(({ rank, label }) => [rank, label])).toEqual([
      [1, "Settlement on 6 Brick · 9 Ore · 3:1 port"],
      [2, "Settlement on 6 Brick"],
      [3, "Settlement on 9 Ore"],
      [4, "Settlement on 6 Brick"],
    ]);
    expect(view.board.marks).toEqual([
      { rank: 1, nodes: [3], edges: [], tiles: [] },
      { rank: 2, nodes: [1], edges: [], tiles: [] },
      { rank: 3, nodes: [4], edges: [], tiles: [] },
    ]);
    expect(view.board.spots.map(({ id }) => id)).toEqual([3, 1, 4, 2]);
    expect(view.board.played).toEqual({ nodes: [2], edges: [], tiles: [] });
    expect(view.played).toMatchObject({ rank: 4, label: "Settlement on 6 Brick", verdict: { kind: "considered" } });
  });

  it("finds a played move outside the top choices from the next frame", () => {
    const position = { frameIndex: 9, seat: "0", value: 0, legal: 30, top: [{ p: 0.9, moves: [{ move: "endTurn", args: [] }] }], played: { rank: 7, p: 0.01 } };
    const nextState = { G: { ...state.G, core: { ...state.G.core, roadsByEdgeId: { "3,4": "0" } } } };
    const view = buildSettleGraphAnalysisView({ position, state, nextState, players });

    expect(view.played.label).toBeNull();
    expect(view.board.played).toEqual({ nodes: [], edges: ["3,4"], tiles: [] });
    expect(view.board.marks).toEqual([]);
  });

  it("offers no choices at a discard, which is ranked a card at a time", () => {
    const position = { frameIndex: 2, seat: "0", value: -0.2, legal: 5, top: [{ p: 0.6, moves: null }], played: null };
    const view = buildSettleGraphAnalysisView({ position, state, players });

    expect(view.choices).toEqual([]);
    expect(view.played).toBeNull();
    expect(view.read.text).toBe("Leans Ash");
  });

  it("rings, in a real analysed duel, the piece each next frame places", () => {
    const replay = {
      source: { kind: "notation" }, isComplete: true,
      match: { playerCount: 2, winnerSeatId: duel.winner.winnerId },
      participants: players.map(({ id, name }) => ({ seatId: id, usernameSnapshot: name })),
    };
    const { frames, analysis } = hydrateArchivedReplayPayload({ replay, record: duel.record, analysis: duel.analysis });
    const byFrame = indexSettleGraphAnalysis(analysis);
    let checked = 0;
    for (const [frameIndex, position] of byFrame) {
      const view = buildSettleGraphAnalysisView({
        position, state: frames[frameIndex].state, nextState: frames[frameIndex + 1]?.state, players,
      });
      for (const nodeId of view.board.played?.nodes ?? []) {
        expect(frames[frameIndex + 1].state.G.core.buildingsByNodeId[nodeId]?.ownerId).toBe(position.seat);
        checked += 1;
      }
      for (const tileId of view.board.played?.tiles ?? []) {
        expect(frames[frameIndex + 1].state.G.core.robberTileId).toBe(tileId);
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThan(10);
  });
});
