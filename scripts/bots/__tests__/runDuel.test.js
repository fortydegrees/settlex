import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LlmDecisionError, prepareModelDecision } from "../../../server/bots/llm/protocol.js";
import { createDuelBudget } from "../duel-budget.mjs";
import { runDuel } from "../run-duel.mjs";

const testGame = vi.hoisted(() => ({ endAfterOpening: false }));
vi.mock("../../../server/serverGame.js", async importOriginal => {
  const actual = await importOriginal();
  const { createCatanGame } = await import("../../../lib/game-runtime/Game.js");
  const game = createCatanGame({ includeDebugMoves: false, includeServerMoves: true });
  return {
    ...actual,
    ServerCatan: {
      ...game,
      endIf(context) {
        if (testGame.endAfterOpening && context.ctx.phase === "main") {
          return { winnerId: "0", reason: "victoryPoints" };
        }
        return game.endIf(context);
      },
    },
  };
});
vi.mock("../duel-budget.mjs", () => ({ createDuelBudget: vi.fn() }));

let outputRoot;
beforeEach(async () => {
  outputRoot = await mkdtemp(join(tmpdir(), "settlehex-run-duel-"));
});
afterEach(async () => {
  testGame.endAfterOpening = false;
  vi.resetAllMocks();
  await rm(outputRoot, { recursive: true, force: true });
});

const inputs = { models: ["test-0", "test-1"], seed: "fixture-paired-seed", env: {} };
const readJson = async (path) => JSON.parse(await readFile(path, "utf8"));
const readTrace = async (outDir) => (await readFile(join(outDir, "trace.jsonl"), "utf8"))
  .trim().split("\n").map(line => JSON.parse(line));
const appliedFallbacks = (summary) => Object.values(summary.seats).reduce((sum, seat) => sum + seat.fallbacks, 0);

describe("headless duel runner", () => {
  it.each(["medium", "high"])("routes %s reasoning effort to both seats and records it", async reasoningEffort => {
    const outDir = join(outputRoot, reasoningEffort);
    const summary = await runDuel({
      ...inputs, outDir, env: { DUEL_REASONING_EFFORT: reasoningEffort, DUEL_SEAT_CALLS: "1" },
      requestChoice: async (config, decision, options) => {
        expect(config.reasoningEffort).toBe(reasoningEffort);
        expect(options.timeoutMs).toBe(60_000);
        const [node, ends] = decision.opening.sites[0];
        return { placements: [{ node, roadTo: ends[0] }] };
      },
    });

    expect(summary).toMatchObject({
      reasoningEffort, requestTimeoutMs: 60_000, maxOutputTokens: 4096,
      stop: { code: "request-limit" },
    });
    expect(Object.values(summary.seats).map(seat => seat.providerCalls)).toEqual([1, 1]);
    await expect(runDuel({
      ...inputs, outDir: join(outputRoot, "unknown"), env: { DUEL_REASONING_EFFORT: "whatever" },
    })).rejects.toThrow("DUEL_REASONING_EFFORT");
  });

  it("routes protocols by seat for identical models and keeps private notes out of artifacts", async () => {
    const outDir = join(outputRoot, "crossover");
    const marker = "private target sentinel";
    const revised = "private revision sentinel";
    const remark = "Good luck!";
    const reads = [];
    testGame.endAfterOpening = true;
    const summary = await runDuel({
      ...inputs, outDir, models: ["same-model", "same-model"],
      env: { DUEL_PROTOCOLS: "v6,v7" },
      requestChoice: async (_config, decision) => {
        const [node, ends] = decision.opening.sites[0];
        const reply = { placements: [{ node, roadTo: ends[0] }] };
        reads.push([decision.position.self.id, decision.protocol, decision.position.privateNote]);
        if (decision.position.self.id !== "1") return reply;
        return { ...reply, privateNote: decision.position.privateNote ? revised : marker, tableTalk: remark };
      },
    });

    expect(summary).toMatchObject({
      status: "completed", protocols: ["settlehex-duel/6", "settlehex-duel/7"], winnerProtocol: "settlehex-duel/6",
      seats: {
        "0": { protocol: "settlehex-duel/6", interaction: { notesRead: 0, noteInitializations: 0, tableTalkApplied: 0 } },
        "1": { protocol: "settlehex-duel/7", interaction: {
          notesRead: 1, noteInitializations: 1, noteRevisions: 1, tableTalkProposed: 2, tableTalkApplied: 2,
        } },
      },
    });
    expect(reads.filter(([seat]) => seat === "0")).toEqual([
      ["0", undefined, undefined], ["0", undefined, undefined],
    ]);
    expect(reads.filter(([seat]) => seat === "1")).toEqual([
      ["1", "settlehex-duel/7", ""], ["1", "settlehex-duel/7", marker],
    ]);
    const trace = await readTrace(outDir);
    const text = JSON.stringify(trace);
    expect(text).not.toContain(marker);
    expect(text).not.toContain(revised);
    expect(text).not.toContain("privateNote");
    const remarkRows = trace.filter(row => row.tableTalk);
    expect(remarkRows.map(row => [row.type, row.playerID, row.move, row.tableTalk])).toEqual([
      ["move.applied", "1", "placeSettlement", remark], ["move.applied", "1", "placeSettlement", remark],
    ]);
    expect(trace.filter(row => row.type === "decision.result").every(row => !JSON.stringify(row).includes(remark))).toBe(true);
    expect(trace.find(row => row.type === "decision.request" && row.noteIncluded)?.input).toContain(remark);
    await expect(runDuel({
      ...inputs, outDir: join(outputRoot, "bad-protocol"), env: { DUEL_PROTOCOLS: "v6,native" },
    })).rejects.toThrow("DUEL_PROTOCOLS");
  });

  it("keeps proposed text from an illegal move out of every trace row", async () => {
    const outDir = join(outputRoot, "rejected-annotation");
    const privateMessage = "Unaccepted private update";
    const publicMessage = "Unaccepted public remark";
    const summary = await runDuel({
      ...inputs, outDir, env: { DUEL_PROTOCOLS: "v7,v6", DUEL_SEAT_CALLS: "1" },
      requestChoice: async (_config, decision) => {
        if (decision.position.self.id === "0") return {
          placements: [{ node: 1000, roadTo: 1001 }],
          privateNote: privateMessage, tableTalk: publicMessage,
        };
        const [node, ends] = decision.opening.sites[0];
        return { placements: [{ node, roadTo: ends[0] }] };
      },
    });

    expect(summary.seats["0"]).toMatchObject({
      fallbacks: 1,
      interaction: { noteUpdatesProposed: 1, noteInitializations: 0, tableTalkProposed: 1, tableTalkApplied: 0 },
    });
    const trace = JSON.stringify(await readTrace(outDir));
    expect(trace).not.toContain(privateMessage);
    expect(trace).not.toContain(publicMessage);
  });

  it("records recognized plan IDs without copying arbitrary model text into the trace", async () => {
    const outDir = join(outputRoot, "plan-output");
    const marker = "private sentinel copied into a plan";
    let plan;
    await runDuel({
      ...inputs, outDir, env: { DUEL_SEAT_CALLS: "20" },
      requestChoice: async (_config, decision) => {
        if (plan) throw new LlmDecisionError("duel-budget");
        if (decision.opening) {
          const [node, ends] = decision.opening.sites[0];
          return { placements: [{ node, roadTo: ends[0] }] };
        }
        if (decision.discard) {
          let remaining = decision.discard.requiredCount;
          return { discardCounts: decision.discard.availableCounts.map(available => {
            const count = Math.min(available, remaining);
            remaining -= count;
            return count;
          }) };
        }
        const current = decision.choices[0].id;
        if (!decision.turnPlan) return { choiceID: current };
        plan = [current, `road:${decision.board.edgeIds[0]}`, marker, "city:999999", "trade:Wood:Ore", "play:knight"];
        return { actions: plan, privateNote: marker };
      },
    });

    expect(plan).toBeDefined();
    const trace = await readTrace(outDir);
    expect(trace.find(row => row.result?.actions)?.result.actions).toEqual([
      plan[0], plan[1], null, null, "trade:Wood:Ore", "play:knight",
    ]);
    expect(JSON.stringify(trace)).not.toContain(marker);
  });

  it("records exhibition style and passes it to the hosted controller", async () => {
    const summary = await runDuel({
      ...inputs, outDir: join(outputRoot, "exhibition"), tableTalkStyle: "exhibition",
      requestChoice: async (config, decision) => {
        expect(config.tableTalkStyle).toBe("exhibition");
        const [node, ends] = decision.opening.sites[0];
        return { placements: [{ node, roadTo: ends[0] }] };
      },
      env: { DUEL_SEAT_CALLS: "1" },
    });

    expect(summary).toMatchObject({ tableTalkStyle: "exhibition", stop: { code: "request-limit" } });
    expect(Object.values(summary.seats).map(seat => seat.providerFailures)).toEqual([0, 0]);
    await expect(runDuel({
      ...inputs, outDir: join(outputRoot, "invalid-style"), tableTalkStyle: "unknown",
    })).rejects.toThrow("table talk style");
  });

  it("preserves the seeded inputs on seat swap and refuses to overwrite a run", async () => {
    const firstOut = join(outputRoot, "first");
    const secondOut = join(outputRoot, "second");
    const run = (outDir, models) => runDuel({
      ...inputs, outDir, models,
      requestChoice: async (config, decision) => {
        const progress = await readJson(join(outDir, "progress.json"));
        expect(progress.status).toBe("running");
        expect(progress.pendingDecision).toMatchObject({ playerID: "0", model: config.model, requestId: 1 });
        expect(config.model).toBe(models[0]);
        expect(config.reasoningEffort).toBe("low");
        expect(config.apiKey).toBe("local-fixture");
        expect(decision.opening.sites.length).toBeGreaterThan(1);
        throw new LlmDecisionError("duel-budget");
      },
    });
    const [first, second] = await Promise.all([
      run(firstOut, inputs.models),
      run(secondOut, [...inputs.models].reverse()),
    ]);

    expect(first.boardFingerprint).toEqual(second.boardFingerprint);
    expect(first.randomFingerprint).toEqual(second.randomFingerprint);
    expect(first.registration.map(({ playerID, model, hostedSeatVerified }) =>
      [playerID, model, hostedSeatVerified])).toEqual([["0", "test-0", true], ["1", "test-1", true]]);
    expect(first.status).toBe("partial");
    expect(second.status).toBe("partial");
    expect(first.stop.code).toBe("duel-budget");
    expect(second.stop.code).toBe("duel-budget");
    expect(first.winnerId).toBeNull();
    expect(first.seats["0"]).toMatchObject({ providerCalls: 0, providerFailures: 0, providerDenied: 1 });
    expect(appliedFallbacks(first)).toBe(0);
    expect(await readJson(join(firstOut, "summary.json"))).toEqual(first);
    expect(await readJson(join(firstOut, "progress.json"))).toEqual(first);
    await expect(run(firstOut, inputs.models)).rejects.toMatchObject({ code: "EEXIST" });
    expect(await readJson(join(firstOut, "summary.json"))).toEqual(first);
  });

  it("correlates opening moves to their original request and stops at the per-seat call cap", async () => {
    const outDir = join(outputRoot, "cap");
    const requestInputs = [];
    const summary = await runDuel({
      ...inputs, outDir, env: { DUEL_SEAT_CALLS: "1", DUEL_PROTOCOLS: "v6,v6" },
      requestChoice: async (config, decision, options) => {
        requestInputs.push(prepareModelDecision(decision).input);
        options.onResponseMetadata({
          model: config.model + "-resolved",
          completed: true,
          arbitraryOutput: "must not appear in the trace",
        });
        return {
          placements: decision.opening.sites.slice(0, 1).map(([node, ends]) => ({ node, roadTo: ends[0] })),
          usage: { inputTokens: 19, outputTokens: 7 },
          hiddenReasoning: "must not appear in the trace",
        };
      },
    });

    const trace = await readTrace(outDir);
    expect(summary).toMatchObject({ status: "partial", comparisonEligible: false, winnerId: null, stop: { code: "request-limit" } });
    expect(appliedFallbacks(summary)).toBe(0);
    expect(Object.values(summary.seats).map(seat => seat.providerCalls)).toEqual([1, 1]);
    expect(trace.filter(entry => entry.type === "decision.request").map(entry => entry.input)).toEqual(requestInputs);
    expect(trace).toContainEqual(expect.objectContaining({
      type: "decision.result", requestId: 1,
      usage: { inputTokens: 19, outputTokens: 7 },
      provider: expect.objectContaining({ model: "test-0-resolved" }),
    }));
    const placement = trace.find(entry => entry.type === "move.applied" && entry.decisionRef === 1);
    expect(placement).toMatchObject({
      source: "model-first-step", decisionKind: "opening", decisionStateID: 2,
      playerID: "0", move: "placeSettlement",
      before: { self: { id: "0", victoryPoints: 0 } },
      after: { publicVP: { "0": 1, "1": 0 } },
    });
    expect(trace).toContainEqual(expect.objectContaining({
      type: "move.applied", playerID: "0", move: "readyUp", source: "forced",
      decisionRef: null, decisionKind: null, decisionStateID: null,
    }));
    expect(trace).toContainEqual(expect.objectContaining({
      type: "move.applied", playerID: "0", move: "placeRoad", source: "plan-continuation",
      decisionRef: 1, decisionKind: "opening", decisionStateID: 2,
    }));
    expect(placement.legalChoices).toContainEqual(expect.objectContaining({ move: placement.move, args: placement.args }));
    expect(JSON.stringify(trace)).not.toContain("must not appear");
    expect(JSON.stringify(trace)).not.toContain("local-fixture");
  });

  it.each(["cancelled", "timeout", "duel-budget"])(
    "accounts for an unsent %s as a local denial",
    async code => {
      const outDir = join(outputRoot, code);
      const summary = await runDuel({
        ...inputs, outDir,
        requestChoice: async (_config, _decision, { onResponseMetadata }) => {
          onResponseMetadata({ model: "not-submitted" });
          throw Object.assign(new LlmDecisionError(code, {
            usage: { inputTokens: 19, outputTokens: 7 },
          }), { submitted: false });
        },
      });
      expect(summary).toMatchObject({
        status: "partial", winnerId: null,
        stop: { code: code === "duel-budget" ? code : "provider-not-submitted" },
      });
      expect(summary.seats["0"]).toMatchObject({
        decisions: 1, providerCalls: 0, providerFailures: 0, providerDenied: 1,
        consecutiveFailures: 0, usage: {}, responseModels: [],
        modelIdentity: { status: "unobserved" },
      });
      expect(appliedFallbacks(summary)).toBe(0);
      const result = (await readTrace(outDir)).find(row => row.type === "decision.result");
      expect(result).toMatchObject({ submitted: false, failure: { code }, usage: null });
      expect(result).not.toHaveProperty("provider");
      expect(result).not.toHaveProperty("modelIdentity");
    }
  );

  it.each([
    { name: "exact", ids: ["test-0", "test-0"], relation: "exact", status: "pinned", eligible: true },
    { name: "alias", ids: ["test-0-2026-11-01", "test-0-2026-11-01"], relation: "resolved-variant", status: "resolved-variant", eligible: false },
    { name: "changed", ids: ["test-0-2026-11-01", "test-0-2026-11-02"], relation: "resolved-variant", status: "changed", eligible: false },
    { name: "unexpected", ids: ["different-model", "different-model"], relation: "unexpected", status: "unexpected", eligible: false },
    { name: "missing", ids: ["test-0", null], relation: "missing", status: "missing", eligible: false },
  ])("keeps the completed outcome with $name provider identity", async ({ name, ids, relation, status, eligible }) => {
    testGame.endAfterOpening = true;
    const outDir = join(outputRoot, name);
    let seat0Calls = 0;
    createDuelBudget.mockResolvedValue({
      requestChoice: async (config, decision, { onResponseMetadata }) => {
        const model = config.model === "test-0" ? ids[seat0Calls++] : config.model;
        if (model != null) onResponseMetadata({ model, completed: true });
        const [node, ends] = decision.opening.sites[0];
        return { placements: [{ node, roadTo: ends[0] }] };
      },
    });
    const summary = await runDuel({
      ...inputs, outDir,
      env: { OPENAI_API_KEY: "local-budget-mock", DUEL_LEDGER: join(outputRoot, "ledger"), DUEL_MAX_USD: "1" },
    });

    expect(summary).toMatchObject({
      mode: "live", status: "completed", comparisonEligible: eligible, winnerId: "0", stop: null,
    });
    expect(summary.seats["0"]).toMatchObject({
      providerCalls: 2, providerFailures: 0, providerDenied: 0,
      modelIdentity: {
        status,
        resolvedModel: name === "changed" ? null : ids[0],
        missingCalls: Number(name === "missing"),
        unexpectedCalls: name === "unexpected" ? 2 : 0,
        changedCalls: Number(name === "changed"),
        resolvedVariantCalls: name === "alias" || name === "changed" ? 2 : 0,
      },
    });
    expect(summary.seats["1"].modelIdentity.status).toBe("pinned");
    const rows = (await readTrace(outDir)).filter(row => row.type === "decision.result" && row.playerID === "0");
    expect(rows).toHaveLength(2);
    expect(rows[1]).toMatchObject({
      submitted: true,
      modelIdentity: { requestedModel: "test-0", returnedModel: ids[1], relation, changed: name === "changed" },
    });
    expect(appliedFallbacks(summary)).toBe(0);
  });

  it("records the configured transport for every live seat and successful or failed request", async () => {
    const outDir = join(outputRoot, "transport");
    createDuelBudget.mockResolvedValue({
      requestChoice: async (config, decision, { onResponseMetadata }) => {
        if (config.model === "gpt-6.1-terra") throw new LlmDecisionError("http-error", { status: 400 });
        onResponseMetadata({ model: config.model, completed: true });
        const [node, ends] = decision.opening.sites[0];
        return { placements: [{ node, roadTo: ends[0] }] };
      },
    });
    const summary = await runDuel({
      ...inputs, outDir, models: ["gpt-6-luna", "gpt-6.1-terra"],
      env: { OPENAI_API_KEY: "local-budget-mock", DUEL_LEDGER: join(outputRoot, "ledger"), DUEL_MAX_USD: "1" },
    });
    const profile = "openai-responses-public-board-cache-v1";
    expect(Object.values(summary.seats).map(seat => seat.transportProfile)).toEqual([profile, profile]);
    const rows = await readTrace(outDir);
    for (const type of ["decision.request", "decision.result"]) {
      expect(rows.filter(row => row.type === type).map(row => row.transportProfile)).toEqual([profile, profile]);
    }
    expect(rows.find(row => row.type === "decision.result" && row.playerID === "0"))
      .toMatchObject({ transportProfile: profile, submitted: true, result: { placements: [expect.any(Object)] } });
    expect(rows.find(row => row.type === "decision.result" && row.playerID === "1"))
      .toMatchObject({ transportProfile: profile, submitted: true, failure: { code: "http-error", status: 400 } });
  });

  it.each([
    [new LlmDecisionError("duel-deadline"), "duel-deadline", 0, false],
    [Object.assign(new LlmDecisionError("duel-budget"), { submitted: true }), "duel-budget", 0, true],
    [new LlmDecisionError("http-error", { status: 404 }), "provider-unavailable", 0, true],
    [new LlmDecisionError("invalid-response"), "provider-failure-limit", 2, true],
  ])("records a partial without applying the stopping fallback for %s", async (error, reason, allowedFallbacks, submitted) => {
    const outDir = join(outputRoot, reason);
    const summary = await runDuel({
      ...inputs, outDir,
      requestChoice: async () => { throw error; },
    });
    expect(summary).toMatchObject({ status: "partial", winnerId: null, stop: { code: reason } });
    expect(summary.seats[summary.stop.playerID].fallbacks).toBe(allowedFallbacks);
    const trace = await readTrace(outDir);
    const lastResult = trace.findLast(row => row.type === "decision.result");
    expect(lastResult.submitted).toBe(submitted);
    if (submitted) {
      expect(lastResult.modelIdentity).toMatchObject({ returnedModel: null, relation: "missing" });
    }
    expect(trace.at(-2)).toMatchObject({ type: "fallback.proposed", applied: false });
    expect(trace[0]).toMatchObject({ type: "run.start", runtimeVersion: summary.runtimeVersion });
    expect(Number.isSafeInteger(summary.runtimeVersion)).toBe(true);
    expect(trace.at(-1)).toMatchObject({
      type: "run.end", status: "partial", runtimeVersion: summary.runtimeVersion,
    });
  });
});
