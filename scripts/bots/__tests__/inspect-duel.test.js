import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { formatDuelInspection, inspectDuel } from "../inspect-duel.mjs";

const board = {
  landTiles: [
    { nodeIds: [1, 3], resource: "Wood", roll: 6 },
    { nodeIds: [1], resource: "Ore", roll: 2 },
    { nodeIds: [2, 3], resource: "Sheep", roll: 5 },
    { nodeIds: [2, 3], resource: "Brick", roll: 8 },
    { nodeIds: [1], resource: "Desert", roll: null }
  ],
  rules: { victoryPointsToWin: 15 }
};
const start = { type: "run.start", models: ["llm-test", "004"], mode: "fixture", seed: "paired" };

async function withTrace(records, callback, { tail = "", summary } = {}) {
  const directory = await mkdtemp(join(tmpdir(), "settlehex-inspect-"));
  try {
    await writeFile(join(directory, "trace.jsonl"), records.map(record => JSON.stringify(record)).join("\n") + "\n" + tail);
    if (summary) await writeFile(join(directory, "summary.json"), JSON.stringify(summary));
    await callback(directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

describe("duel trace inspection", () => {
  it("scores applied openings against only the legal sites at their revision", async () => {
    await withTrace([
      start,
      {
        type: "decision.request", playerID: "0", stateID: 2, requestId: 1,
        input: JSON.stringify({ board, opening: { sites: [[1, [2]], [2, [1]]] } })
      },
      {
        type: "move.applied", playerID: "0", stateID: 2, stage: "placement:settlement",
        move: "placeSettlement", args: [1], source: "decision", decisionRef: 1
      },
      {
        type: "move.applied", playerID: "0", stateID: 8, stage: "placement:settlement",
        move: "autoPlaceSettlement", args: [], source: "fallback", fallback: "timeout",
        legalChoices: [{ move: "placeSettlement", args: [2] }, { move: "placeSettlement", args: [3] }],
        after: { events: [{ type: "build:settlement", actorId: "0", data: { nodeId: 2, initialPlacement: true } }] }
      },
      {
        type: "move.applied", playerID: "1", stateID: 9, stage: "placement:settlement",
        move: "placeSettlement", args: [3], source: "controller"
      }
    ], async directory => {
      const report = await inspectDuel(directory);
      expect(report.seats["0"].opening).toMatchObject({
        pips: 15,
        diversity: 4,
        production: { Wood: 5, Ore: 1, Sheep: 4, Brick: 5 },
        placements: [
          { nodeId: 1, stateID: 2, pips: 6, diversity: 2, legalRange: { sites: 2, pips: [6, 9], diversity: [2, 2] } },
          { nodeId: 2, stateID: 8, pips: 9, diversity: 2, legalRange: { sites: 2, pips: [9, 14], diversity: [2, 3] } }
        ]
      });
      expect(report.seats["1"].opening.placements[0].legalRange).toBeNull();
    });
  });

  it("reports scoring builds and only end turns with a proven directly winning build", async () => {
    const move = { type: "move.applied", playerID: "0", stage: "main:postRoll" };
    const winningCity = { move: "placeCity", args: [12] };
    const before = { self: { victoryPoints: 14 } };
    await withTrace([
      start,
      { type: "decision.request", playerID: "0", stateID: 2, requestId: 1, analysisView: { board } },
      { ...move, stateID: 30, ...winningCity },
      { ...move, stateID: 31, move: "placeSettlement", args: [21] },
      { ...move, stateID: 31, move: "endTurn", before: { self: { victoryPoints: 13 } }, legalChoices: [winningCity] },
      { ...move, stateID: 32, move: "endTurn", before, legalChoices: [winningCity], source: "decision" },
      { ...move, stateID: 33, move: "endTurn", before, legalChoices: [] },
      { ...move, stateID: 34, move: "autoEndTurn", before, legalChoices: [winningCity], source: "fallback" },
      { ...move, stateID: 35, move: "endTurn", before }
    ], async directory => {
      const { seats: { "0": seat } } = await inspectDuel(directory);
      expect(seat.builds).toEqual({ openingSettlements: 0, settlements: 1, cities: 1 });
      expect(seat.missedDirectWins).toEqual([
        { stateID: 32, source: "decision", options: [winningCity] },
        { stateID: 34, source: "fallback", options: [winningCity] }
      ]);
      expect(seat.endTurnsWithoutLegalSnapshot).toBe(1);
    });
  });

  it("distinguishes replies, authoritative moves, fallbacks, and unfinished trace writes", async () => {
    await withTrace([
      start,
      { type: "decision.request", playerID: "0", stateID: 2, requestId: 1 },
      {
        type: "decision.result", playerID: "0", stateID: 2, requestId: 1, latencyMs: 100,
        provider: { model: "llm-test-pinned" }, result: { choice: "A1" },
        usage: { inputTokens: 750, outputTokens: 50, cachedInputTokens: 500 }
      },
      { type: "move.applied", playerID: "0", stateID: 2, source: "decision", decisionRef: 1, move: "rollDice" },
      { type: "plan.interrupted", playerID: "0", stateID: 3 },
      { type: "decision.request", playerID: "0", stateID: 3, requestId: 2 },
      { type: "decision.result", playerID: "0", stateID: 3, requestId: 2, latencyMs: 160, failure: { code: "timeout" } },
      { type: "fallback.proposed", playerID: "0", stateID: 3, reason: "timeout" },
      { type: "move.applied", playerID: "0", stateID: 3, source: "fallback", fallback: "timeout", move: "autoEndTurn" },
      { type: "move.rejected", playerID: "0", stateID: 10, move: "placeRoad" },
      { type: "decision.request", playerID: "0", stateID: 11, requestId: 3 }
    ], async directory => {
      const report = await inspectDuel(directory);
      expect(report.run).toMatchObject({ status: "running", ignoredPartialLine: true });
      expect(report.seats["0"]).toMatchObject({
        decisions: { requests: 3, replies: 1, failures: 1, pending: 1, linked: 1, interruptions: 1 },
        moves: { applied: 2, rejected: 1, sources: { decision: 1, fallback: 1 } },
        fallbacks: { proposed: { timeout: 1 }, applied: { timeout: 1 } },
        usage: { inputTokens: 750, outputTokens: 50, cachedInputTokens: 500 },
        latency: { samples: 2, p50: 100, p95: 160, max: 160 },
        responseModels: ["llm-test-pinned"]
      });
      expect(formatDuelInspection(report)).toMatch(/running.*\n[\s\S]*2 applied/);
    }, { tail: '{"type":"decision.res' });
  });

  it("uses the final summary for eligibility and verified scores", async () => {
    await withTrace([start], async directory => {
      const report = await inspectDuel(directory);
      expect(report.run).toMatchObject({ status: "completed", winnerId: "0", comparisonEligible: false });
      expect(report.seats["0"].score).toEqual({ trueVP: 15, publicVP: 12 });
      expect(report.seats["0"].transportProfile).toBe("openai-responses-public-board-cache-v1");
      expect(report.seats["1"].transportProfile).toBeNull();
      expect(formatDuelInspection(report)).toContain("Transport profile: openai-responses-public-board-cache-v1");
    }, {
      summary: { ...start, status: "completed", winnerId: "0", comparisonEligible: false,
        seats: { "0": { trueVP: 15, publicVP: 12, transportProfile: "openai-responses-public-board-cache-v1" } }
      }
    });
  });

  it("reports recorded request and result profiles in a partial trace", async () => {
    const transportProfile = "openai-responses-public-board-cache-v1";
    await withTrace([
      start,
      { type: "decision.request", playerID: "0", requestId: 1, transportProfile },
      { type: "decision.result", playerID: "1", requestId: 2, transportProfile, submitted: false }
    ], async directory => {
      const report = await inspectDuel(directory);
      expect(report.run.status).toBe("running");
      expect(report.seats["0"].transportProfile).toBe(transportProfile);
      expect(report.seats["1"].transportProfile).toBe(transportProfile);
    }, { tail: '{"type":"decision.res' });
  });

  it("links continued moves and interruptions to their originating request", async () => {
    const request = { type: "decision.request", playerID: "0", stateID: 20, requestId: 7 };
    const applied = { type: "move.applied", playerID: "0", decisionRef: 7 };
    const interrupted = { type: "plan.interrupted", playerID: "0", stateID: 22, originStateID: 20, decisionRef: 7, decisionKind: "turn" };
    await withTrace([
      start,
      request,
      { ...request, type: "decision.result", latencyMs: 55 },
      { ...applied, stateID: 20, source: "model-first-step", move: "maritimeTrade" },
      { ...applied, stateID: 21, source: "plan-continuation", move: "placeCity" },
      interrupted,
      { ...request, stateID: 22, requestId: 8 },
      { ...request, type: "decision.result", stateID: 22, requestId: 8, latencyMs: 7, submitted: false, failure: { code: "budget-cap" } }
    ], async directory => {
      const report = await inspectDuel(directory);
      expect(report.seats["0"]).toMatchObject({
        decisions: { requests: 2, replies: 1, linked: 1, denied: 1, pending: 0, interruptions: 1 },
        moves: { applied: 2, sources: { "model-first-step": 1, "plan-continuation": 1 } },
        interruptedPlans: [{ stateID: 22, originStateID: 20, decisionRef: 7, kind: "turn" }],
        latency: { samples: 1, p50: 55, p95: 55, max: 55 },
      });
      expect(report.run).toMatchObject({ status: "partial", ignoredPartialLine: false, stop: "budget-cap" });
    }, { tail: JSON.stringify({ type: "run.end", status: "partial", stop: { code: "budget-cap" } }) });
  });

  it("uses legacy provider counters, honors explicit usage, and distinguishes missing counters from zero", async () => {
    const result = { type: "decision.result", playerID: "0" };
    await withTrace([
      start,
      {
        ...result,
        usage: { inputTokens: 1000, outputTokens: 200 },
        provider: { cachedTokens: 700, cacheWriteTokens: 120, reasoningTokens: 25 }
      },
      {
        ...result,
        usage: { inputTokens: 800, outputTokens: 100, cachedInputTokens: 0, cacheWriteTokens: 0, reasoningTokens: 4 },
        provider: { cachedTokens: 600, cacheWriteTokens: 150, reasoningTokens: 30 }
      },
      { ...result, usage: { inputTokens: 200, outputTokens: 50 }, provider: { cachedTokens: null, reasoningTokens: null } },
      { ...result, submitted: false, failure: { code: "budget-cap" } },
      { ...result, playerID: "1", usage: { inputTokens: 10, outputTokens: 0 }, provider: { cachedTokens: null, reasoningTokens: 0 } },
    ], async directory => {
      const report = await inspectDuel(directory);
      expect(report.seats["0"]).toMatchObject({
        usage: { inputTokens: 2000, outputTokens: 350, cachedInputTokens: 700, cacheWriteTokens: 120, reasoningTokens: 29 },
        usageCoverage: { responses: 3, inputTokens: 3, outputTokens: 3, cachedInputTokens: 2, cacheWriteTokens: 2, reasoningTokens: 2 },
      });
      expect(report.seats["1"].usage).toEqual({ inputTokens: 10, outputTokens: 0, cachedInputTokens: null, cacheWriteTokens: null, reasoningTokens: 0 });
      expect(report.seats["1"].usageCoverage.cacheWriteTokens).toBe(0);
      expect(report.seats["0"].transportProfile).toBeNull();
      const output = formatDuelInspection(report);
      expect(output).not.toContain("Transport profile:");
      expect(output).toContain("700 cached on 2/3 responses");
      expect(output).toContain("120 cache-write tokens on 2/3 responses");
      expect(output).toContain("cache-write tokens unavailable");
      expect(output).toContain("29 reasoning on 2/3 responses");
      expect(output).toContain("cached unavailable");
      expect(output).toContain("0 reasoning");
    });
  });

  it("reports an explicitly observed zero cache-write count", async () => {
    await withTrace([
      start,
      { type: "decision.result", playerID: "0", provider: { cacheWriteTokens: 0 } }
    ], async directory => {
      const report = await inspectDuel(directory);
      expect(report.seats["0"].usage.cacheWriteTokens).toBe(0);
      expect(report.seats["0"].usageCoverage.cacheWriteTokens).toBe(1);
      expect(formatDuelInspection(report)).toContain("0 cache-write tokens");
    });
  });
});
