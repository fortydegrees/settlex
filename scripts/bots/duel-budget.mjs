import { randomInt, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { LlmDecisionError, estimateLlmRequestBytes, prepareModelDecision } from "../../server/bots/llm/protocol.js";
import { requestLlmChoice, getLlmMaxOutputTokens } from "../../server/bots/llm/provider.js";

// Standard short-context pricing, 25 Nov 2026, per million tokens. Using the
// default 30-minute cache-write rate for all input conservatively ignores discounts.
const rates = new Map([
  ["gpt-6-luna", [0.125, 0.5]],
  ["gpt-6.1-terra", [1.25, 5]],
  ["gpt-6.2-sol", [2.5, 10]],
  ["gpt-6.2-astra", [10, 40]]
]);
function cost([inputRate, outputRate], input, output) {
  return (input * inputRate + output * outputRate) / 1e6;
}

function submissionError(code, submitted = false, usage) {
  const error = new LlmDecisionError(code, { usage });
  error.submitted = submitted;
  return error;
}

function requireTransmissionWindow(signal, deadline) {
  if (signal?.aborted) throw submissionError("cancelled");
  if (Date.now() >= deadline) throw submissionError("duel-deadline");
}

async function updateLedger(file, limitUsd, update, beforeLock) {
  const lock = file + ".lock";
  // A paid response already owns its reservation. Allow its receipt to settle
  // during parallel tournaments while keeping pre-send admission responsive.
  const expires = Date.now() + (beforeLock ? 5_000 : 60_000);
  for (;;) {
    beforeLock?.();
    try {
      await mkdir(lock);
      break;
    } catch (error) {
      if (error.code !== "EEXIST" || Date.now() >= expires) throw new LlmDecisionError("duel-budget");
      await delay(randomInt(15, 50));
    }
  }
  try {
    let ledger;
    try {
      ledger = JSON.parse(await readFile(file, "utf8"));
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      ledger = { version: 1, limitUsd, entries: [] };
    }
    if (ledger?.limitUsd !== limitUsd || ledger.version !== 1 || !Array.isArray(ledger.entries) ||
        ledger.entries.some(entry => !Number.isFinite(entry?.chargeUsd) || entry.chargeUsd < 0)) {
      throw new LlmDecisionError("duel-budget");
    }
    const result = update(ledger.entries);
    const temp = file + ".tmp";
    await writeFile(temp, JSON.stringify(ledger) + "\n", { mode: 0o600 });
    await rename(temp, file);
    return result;
  } finally {
    await rm(lock, { recursive: true });
  }
}

export async function createDuelBudget({ ledgerPath, limitUsd, infer = requestLlmChoice, deadline = process.env.DUEL_DEADLINE }) {
  if (!ledgerPath || !Number.isFinite(limitUsd) || limitUsd <= 0) throw submissionError("duel-budget");
  const end = deadline ? Date.parse(deadline) : Infinity;
  if (Number.isNaN(end)) throw new Error("Invalid DUEL_DEADLINE");
  const file = path.resolve(ledgerPath);
  try {
    await mkdir(path.dirname(file), { recursive: true });
  } catch {
    throw submissionError("duel-budget");
  }
  return {
    async requestChoice(config, decision, options = {}) {
      const checkWindow = () => requireTransmissionWindow(options.signal, end);
      checkWindow();
      const rate = rates.get(config.model);
      if (config.provider !== "openai" || !rate) throw submissionError("duel-budget");
      const wire = prepareModelDecision(decision);
      // UTF-8 bytes exceed the possible content tokens for these text-only
      // requests; add headroom for message framing, schema compilation and tags.
      const inputBound = estimateLlmRequestBytes(wire);
      const reserveUsd = cost(rate, inputBound, getLlmMaxOutputTokens(config));
      const id = randomUUID();
      try {
        await updateLedger(file, limitUsd, entries => {
          checkWindow();
          const committed = entries.reduce((sum, entry) => sum + entry.chargeUsd, 0);
          if (!Number.isFinite(committed) || committed + reserveUsd > limitUsd) throw new LlmDecisionError("duel-budget");
          entries.push({ id, model: config.model, start: new Date().toISOString(), reserveUsd, chargeUsd: reserveUsd, status: "reserved" });
        }, checkWindow);
      } catch (error) {
        if (error instanceof LlmDecisionError && error.submitted === false) throw error;
        throw submissionError("duel-budget");
      }
      let usage;
      let providerMetadata;
      let attempted = false;
      let status = "failed";
      try {
        checkWindow();
        // Pin Standard billing even if the OpenAI project defaults to a premium tier.
        const fetchStandard = (url, init) => {
          const body = JSON.stringify({ ...JSON.parse(init.body), service_tier: "default" });
          checkWindow();
          if (init.signal?.aborted) throw submissionError("timeout");
          attempted = true;
          return fetch(url, { ...init, body });
        };
        const result = await infer(config, decision, {
          ...options, fetchImpl: fetchStandard,
          onResponseMetadata: metadata => {
            providerMetadata = metadata;
            options.onResponseMetadata?.(metadata);
          }
        });
        usage = result?.usage;
        status = "returned";
        return result;
      } catch (error) {
        usage = error?.usage;
        if (!attempted && (error?.submitted === false || infer === requestLlmChoice)) {
          status = "unsent";
          // The built-in adapter may normalize a cancellation before passing it back.
          throw submissionError(error?.code ?? "inference-failed");
        }
        throw error;
      } finally {
        try {
          await updateLedger(file, limitUsd, entries => {
            const entry = entries.find(item => item.id === id);
            if (!entry) throw new LlmDecisionError("duel-budget");
            entry.status = status;
            entry.end = new Date().toISOString();
            if (providerMetadata) entry.provider = providerMetadata;
            if (status === "unsent") {
              entry.chargeUsd = 0;
            } else if (Number.isSafeInteger(usage?.inputTokens) && usage.inputTokens >= 0 &&
                Number.isSafeInteger(usage.outputTokens) && usage.outputTokens >= 0) {
              entry.usage = { inputTokens: usage.inputTokens, outputTokens: usage.outputTokens };
              entry.chargeUsd = cost(rate, usage.inputTokens, usage.outputTokens);
            }
          });
        } catch {
          throw submissionError("duel-budget", attempted, usage);
        }
      }
    }
  };
}
