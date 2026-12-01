import { afterEach, expect, it, vi } from "vitest";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createDuelBudget } from "../duel-budget.mjs";

const dirs = [];
afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  for (const dir of dirs.splice(0)) await rm(dir, { recursive: true });
});

async function newLedgerPath() {
  const dir = await mkdtemp(path.join(os.tmpdir(), "duel-budget-"));
  dirs.push(dir);
  return path.join(dir, "ledger.json");
}

const config = { provider: "openai", model: "gpt-6.2-astra", apiKey: "fixture" };
const decision = { board: {}, position: {}, choices: [{ id: "A1", label: "End" }] };

it("shares reserved funds across callers and retains an unknown charge after failure", async () => {
  const ledgerPath = await newLedgerPath();
  const options = {
    ledgerPath,
    limitUsd: 0.085,
    infer: async () => { throw new Error("unknown charge"); }
  };
  const a = await createDuelBudget(options);
  const b = await createDuelBudget(options);
  const results = await Promise.allSettled([a.requestChoice(config, decision), b.requestChoice(config, decision)]);
  expect(results.map(r => r.reason.code ?? r.reason.message).sort()).toEqual(["duel-budget", "unknown charge"]);
  const { entries } = JSON.parse(await readFile(ledgerPath));
  expect(entries).toHaveLength(1);
  expect(entries[0].chargeUsd).toBe(entries[0].reserveUsd);
});

it("records usage and model identity and releases unused credit for later decisions", async () => {
  const ledgerPath = await newLedgerPath();
  const metadata = { model: "gpt-6.2-astra", completed: true, cachedTokens: 12, reasoningTokens: 6 };
  const onResponseMetadata = vi.fn();
  const budget = await createDuelBudget({
    ledgerPath,
    limitUsd: 0.15,
    infer: async (_config, _decision, options) => {
      options.onResponseMetadata(metadata);
      return { choiceID: "A1", usage: { inputTokens: 100, outputTokens: 20 } };
    }
  });
  await budget.requestChoice(config, decision, { onResponseMetadata });
  await budget.requestChoice(config, decision);
  const { entries } = JSON.parse(await readFile(ledgerPath));
  expect(entries.map(entry => entry.chargeUsd)).toEqual([0.0018, 0.0018]);
  expect(onResponseMetadata).toHaveBeenCalledWith(metadata);
  expect(entries[0].provider).toEqual(metadata);
  expect(JSON.stringify(entries)).not.toContain(config.apiKey);
});

it("rejects expired studies and unknown prices before calling the provider", async () => {
  const infer = vi.fn();
  const options = { ledgerPath: await newLedgerPath(), limitUsd: 1, infer };
  const expired = await createDuelBudget({ ...options, deadline: "2000-01-01T00:00:00Z" });
  await expect(expired.requestChoice(config, decision)).rejects.toMatchObject({ code: "duel-deadline" });
  const budget = await createDuelBudget(options);
  await expect(budget.requestChoice({ ...config, model: "unpriced-model" }, decision))
    .rejects.toMatchObject({ code: "duel-budget" });
  expect(infer).not.toHaveBeenCalled();
});

it("does not reserve credit when already cancelled", async () => {
  const ledgerPath = await newLedgerPath();
  const infer = vi.fn();
  const budget = await createDuelBudget({ ledgerPath, limitUsd: 1, infer });
  const signal = AbortSignal.abort();
  await expect(budget.requestChoice(config, decision, { signal }))
    .rejects.toMatchObject({ code: "cancelled", submitted: false });
  expect(infer).not.toHaveBeenCalled();
  await expect(readFile(ledgerPath)).rejects.toMatchObject({ code: "ENOENT" });
});

it.each(["duel-deadline", "cancelled"])("releases the reservation if %s stops transport after admission", async (code) => {
  const ledgerPath = await newLedgerPath();
  const signal = new AbortController();
  const deadline = "2026-11-25T12:00:00Z";
  let now = Date.parse(deadline) - 1;
  vi.spyOn(Date, "now").mockImplementation(() => now);
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  const budget = await createDuelBudget({
    ledgerPath, limitUsd: 1, deadline,
    infer: async (_config, _decision, options) => {
      if (code === "duel-deadline") now++;
      else signal.abort();
      return options.fetchImpl("https://api.openai.com/v1/responses", { body: "{}", signal: options.signal });
    }
  });
  await expect(budget.requestChoice(config, decision, { signal: signal.signal }))
    .rejects.toMatchObject({ code, submitted: false });
  expect(fetch).not.toHaveBeenCalled();
  const { entries } = JSON.parse(await readFile(ledgerPath));
  expect(entries).toHaveLength(1);
  expect(entries[0].reserveUsd).toBeGreaterThan(0);
  expect(entries[0]).toMatchObject({ status: "unsent", chargeUsd: 0 });
});

it("keeps the unknown charge when cancellation interrupts an attempted Standard request", async () => {
  const ledgerPath = await newLedgerPath();
  const controller = new AbortController();
  const fetch = vi.fn(async () => {
    controller.abort();
    throw controller.signal.reason;
  });
  vi.stubGlobal("fetch", fetch);
  const budget = await createDuelBudget({ ledgerPath, limitUsd: 1 });
  await expect(budget.requestChoice(config, decision, { signal: controller.signal }))
    .rejects.toMatchObject({ code: "cancelled" });
  expect(fetch).toHaveBeenCalledOnce();
  expect(JSON.parse(fetch.mock.calls[0][1].body).service_tier).toBe("default");
  const { entries } = JSON.parse(await readFile(ledgerPath));
  expect(entries).toHaveLength(1);
  expect(entries[0]).toMatchObject({ status: "failed", chargeUsd: entries[0].reserveUsd });
});

it.each([
  "unterminated ledger",
  JSON.stringify({ limitUsd: 1, version: 1, entries: [{ chargeUsd: -1 }] })
])("stops before inference when the admission ledger is invalid (%s)", async damagedLedger => {
  const ledgerPath = await newLedgerPath();
  await writeFile(ledgerPath, damagedLedger);
  const infer = vi.fn();
  const budget = await createDuelBudget({ ledgerPath, limitUsd: 1, infer });

  await expect(budget.requestChoice(config, decision))
    .rejects.toMatchObject({ code: "duel-budget", submitted: false });
  expect(infer).not.toHaveBeenCalled();
  expect(await readFile(ledgerPath, "utf8")).toBe(damagedLedger);
});

it("stops after a reconciliation write failure and preserves the attempted reservation", async () => {
  const ledgerPath = await newLedgerPath();
  const fetch = vi.fn(async () => {
    await mkdir(ledgerPath + ".tmp");
    return Response.json({
      status: "completed",
      output: [{
        type: "message", role: "assistant", status: "completed",
        content: [{ type: "output_text", text: '{"choice":"A1"}' }]
      }],
      usage: { input_tokens: 100, output_tokens: 20 }
    });
  });
  vi.stubGlobal("fetch", fetch);
  const budget = await createDuelBudget({ ledgerPath, limitUsd: 1 });

  await expect(budget.requestChoice(config, decision)).rejects.toMatchObject({
    code: "duel-budget", submitted: true, usage: { inputTokens: 100, outputTokens: 20 }
  });
  expect(fetch).toHaveBeenCalledOnce();
  const { entries } = JSON.parse(await readFile(ledgerPath));
  expect(entries).toHaveLength(1);
  expect(entries[0]).toMatchObject({ status: "reserved", chargeUsd: entries[0].reserveUsd });
});

it("reports an unsent reconciliation write failure without releasing unrecorded credit", async () => {
  const ledgerPath = await newLedgerPath();
  const controller = new AbortController();
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  const budget = await createDuelBudget({
    ledgerPath, limitUsd: 1,
    infer: async (_config, _decision, options) => {
      await mkdir(ledgerPath + ".tmp");
      controller.abort();
      return options.fetchImpl("https://api.openai.com/v1/responses", { body: "{}", signal: options.signal });
    }
  });

  await expect(budget.requestChoice(config, decision, { signal: controller.signal }))
    .rejects.toMatchObject({ code: "duel-budget", submitted: false });
  expect(fetch).not.toHaveBeenCalled();
  const { entries } = JSON.parse(await readFile(ledgerPath));
  expect(entries).toHaveLength(1);
  expect(entries[0]).toMatchObject({ status: "reserved", chargeUsd: entries[0].reserveUsd });
});

it("reserves the full medium reasoning allowance for Sol before sending", async () => {
  const infer = vi.fn();
  const budget = await createDuelBudget({ ledgerPath: await newLedgerPath(), limitUsd: 0.04, infer });
  await expect(budget.requestChoice({ ...config, model: "gpt-6.2-sol", reasoningEffort: "medium" }, decision))
    .rejects.toMatchObject({ code: "duel-budget", submitted: false });
  expect(infer).not.toHaveBeenCalled();
});

it("waits for another match to finish its ledger write after receiving a paid reply", async () => {
  const ledgerPath = await newLedgerPath();
  const realNow = Date.now;
  let waits = 0;
  const fetch = vi.fn(async () => {
    await mkdir(ledgerPath + ".lock");
    // Model a financial write queued for six seconds without slowing the test.
    vi.spyOn(Date, "now").mockImplementation(() => realNow() + (waits++ ? 6_000 : 0));
    setTimeout(() => { void rm(ledgerPath + ".lock", { recursive: true, force: true }); }, 65);
    return Response.json({
      status: "completed",
      output: [{ type: "message", role: "assistant", status: "completed",
        content: [{ type: "output_text", text: '{"choice":"A1"}' }] }],
      usage: { input_tokens: 100, output_tokens: 20 }
    });
  });
  vi.stubGlobal("fetch", fetch);
  const budget = await createDuelBudget({ ledgerPath, limitUsd: 1 });
  await expect(budget.requestChoice(config, decision)).resolves.toMatchObject({ choiceID: "A1" });
  expect(JSON.parse(await readFile(ledgerPath)).entries[0].status).toBe("returned");
});
