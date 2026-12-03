import { describe, expect, it, vi } from "vitest";
import { analyseArchivedGame } from "../archive/analysis/analyseArchivedGame.js";
import { exportSettleHexNotationArchive } from "@settlehex/game-core";
import { buildDuelOpeningArchive } from "./helpers/duelOpeningArchive.js";
import { buildReplayFrames } from "../../lib/server/replays/buildReplayFrames.js";
import { buildNotationReplayFile } from "../../lib/replays/notationReplay.js";
import { selectReplayAnalysis } from "../../lib/replays/replayAnalysis.js";

// Stands in for the worker: ranks the legal settlement spots by node id
// (highest first) and offers rollDice ahead of endTurn otherwise.
const fakeAnalyse = vi.fn(async ({ playerId, state }) => {
  const stage = state.ctx.activePlayers?.[playerId];
  if (state.ctx.phase === "placement" && stage === "settlement") {
    const nodes = [...state.G.valids.nodes].sort((a, b) => b - a);
    const weights = nodes.map((_, index) => 1 / (index + 1));
    const total = weights.reduce((sum, w) => sum + w, 0);
    return {
      value: 0.25,
      legalActionCount: nodes.length,
      actions: nodes.map((node, index) => ({
        actionId: index,
        probability: weights[index] / total,
        plannedMoves: [{ move: "placeSettlement", args: [node] }],
      })),
    };
  }
  if (state.ctx.phase === "placement" && stage === "road") {
    return {
      value: -0.1,
      legalActionCount: state.G.valids.edges.length,
      actions: state.G.valids.edges.map((edge, index) => ({
        actionId: 108 + index,
        probability: 1 / state.G.valids.edges.length,
        plannedMoves: [{ move: "placeRoad", args: [edge] }],
      })),
    };
  }
  return {
    value: 0.05,
    legalActionCount: 2,
    actions: [
      { actionId: 295, probability: 0.6, plannedMoves: [{ move: "endTurn", args: [] }] },
      { actionId: 294, probability: 0.4, plannedMoves: [{ move: "rollDice", args: [] }] },
    ],
  };
});

describe("analyseArchivedGame", () => {
  it("analyses every player decision and records where the played move ranked", async () => {
    const archive = buildDuelOpeningArchive();
    const analysis = await analyseArchivedGame({ archive, analyse: fakeAnalyse, model: { sha256: "a".repeat(64), checkpoint: "009" } });

    expect(analysis).toMatchObject({ format: "settlehex-analysis", version: 1, model: { checkpoint: "009" } });
    // readyUp is not a decision; four settlements, four roads and the roll are.
    expect(analysis.positions.map(({ frame }) => frame)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10]);
    const [firstSettlement] = analysis.positions;
    expect(firstSettlement).toMatchObject({ seat: "0", value: 0.25 });
    expect(firstSettlement.top).toHaveLength(5);
    // The driver always takes the first listed spot; the stand-in ranks by node id.
    const playedNode = archive.log[2].action.payload.args[0];
    const nodes = Object.keys(firstSettlement.spots).map(Number).sort((a, b) => b - a);
    expect(firstSettlement.played.rank).toBe(nodes.indexOf(playedNode) + 1);
    expect(firstSettlement.played.p).toBeCloseTo(firstSettlement.spots[playedNode], 4);
    expect(Object.values(firstSettlement.spots).reduce((sum, p) => sum + p, 0)).toBeCloseTo(1, 3);
    // The roll: the stand-in preferred ending the turn.
    expect(analysis.positions.at(-1)).toMatchObject({ played: { rank: 2, p: 0.4 } });
    expect(analysis.positions.at(-1).spots).toBeUndefined();
  });

  it("maps each analysed position to its notation replay frame", async () => {
    const archive = buildDuelOpeningArchive();
    const analysis = await analyseArchivedGame({ archive, analyse: fakeAnalyse, model: { sha256: "a".repeat(64) } });

    // Readiness is not a logical action, so the first settlement is notation frame 0.
    expect(analysis.positions.map(({ logical }) => logical)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);

    // The compact replay numbers nodes its own way; the analysis follows it.
    const { record } = exportSettleHexNotationArchive(archive, () => buildReplayFrames({ ...archive, readOnly: true }));
    const { frames } = buildNotationReplayFile(record);
    const notation = selectReplayAnalysis(analysis, "notation");
    let settlements = 0;
    for (const position of notation.positions) {
      const before = frames[position.frameIndex].state.G;
      const after = frames[position.frameIndex + 1].state.G.core;
      const built = Object.keys(after.buildingsByNodeId).filter((node) => !(node in before.core.buildingsByNodeId));
      if (position.spots) {
        expect(built).toHaveLength(1);
        expect(position.spots[built[0]]).toBeCloseTo(position.played.p, 4);
        settlements += 1;
      }
      for (const { moves } of position.top) {
        if (moves[0].move === "placeRoad") expect(before.coreTopology.edgeIds).toContain(moves[0].args[0]);
      }
    }
    expect(settlements).toBe(4);
  });

  it("skips a position the worker cannot read without losing the rest", async () => {
    const archive = buildDuelOpeningArchive();
    const flaky = vi.fn(async (request) => {
      if (request.state.ctx.phase !== "placement") throw new Error("unsupported stage");
      return fakeAnalyse(request);
    });
    const analysis = await analyseArchivedGame({ archive, analyse: flaky, model: { sha256: "a".repeat(64) } });

    expect(analysis.positions).toHaveLength(8);
    expect(analysis.skipped).toBe(1);
  });
});
