import { spawn } from "node:child_process";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { constants, createReadStream, closeSync, fdatasyncSync, openSync, renameSync, writeFileSync } from "node:fs";
import { access, mkdir, realpath } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { InitializeGame } from "boardgame.io/dist/cjs/internal.js";
import { Master } from "boardgame.io/dist/cjs/master.js";
import { Server } from "boardgame.io/dist/cjs/server.js";
import { getPublicVictoryPoints, getVictoryPoints, STANDARD_RESOURCES } from "@settlehex/game-core";
import { CURRENT_RUNTIME_VERSION } from "../../lib/game-runtime/runtimeVersion.js";
import { getLlmBotConfig, signLlmSeat } from "../../lib/server/bots/llmConfig.js";
import { BOARD_SOURCE_IDS } from "../../lib/shared/gameModes.js";
import { BotManager } from "../../server/bots/BotManager.js";
import { SettleGraphV2Client } from "../../server/bots/SettleGraphV2Client.js";
import { SettleGraphV2BotManager } from "../../server/bots/settleGraphV2BotManager.js";
import { LlmBotManager } from "../../server/bots/llm/LlmBotManager.js";
import { buildLlmDecision } from "../../server/bots/llm/decision.js";
import { buildLlmBoard, buildLlmPosition, DEV_CARD_TYPES } from "../../server/bots/llm/decisionObservation.js";
import { getLlmMaxOutputTokens, getLlmTransportProfile } from "../../server/bots/llm/provider.js";
import {
  BASELINE_DUEL_PROTOCOL_VERSION,
  DUEL_PROTOCOL_VERSION,
  prepareModelDecision,
} from "../../server/bots/llm/protocol.js";
import { getTurnOptions } from "../../server/bots/llm/turnPlan.js";
import { dispatchMatchUpdate } from "../../server/dispatch/dispatchMatchUpdate.js";
import { ServerCatan } from "../../server/serverGame.js";
import { getStagePlayers, resolveStageKey } from "../../server/stagePolicy.js";

const NATIVE_ID = "004";
const NATIVE_BOT_KEY = "settlegraph-v2";
const SG004_SHA = "203407dd5d79e3f94540f27830205ce8fbbcbe59e503b02923164788f09c6bd0";
const SEATS = ["0", "1"];
const HOST_ACCOUNT = "local-duel-runner";
const MAX_DISPATCHES = 4000;
const MAX_CONSECUTIVE_PROVIDER_FAILURES = 3;
const SETUP = {
  modeId: "duel",
  rulesetId: "duel",
  boardSourceId: BOARD_SOURCE_IDS.SETTLEGRAPH_V2_NATIVE_V1,
};
const STOP_PROVIDER_CODES = new Set(["duel-budget", "duel-deadline"]);
const STOP_HTTP_STATUSES = new Set([400, 401, 403, 404, 422]);
const KNOWN_ERRORS = new Set([
  ...STOP_PROVIDER_CODES,
  "cancelled", "timeout", "http-error", "network-error", "invalid-response",
  "request-too-large", "response-too-large", "unsupported-provider",
  "invalid-opening", "invalid-turn-plan", "invalid-discard", "request-limit", "config-unavailable",
  "concurrency-limit", "illegal-choice", "inference-failed", "invalid-state", "stale-state", "invalid-protocol",
]);

function required(value, name) {
  if (!value?.trim()) throw new Error(`${name} is required.`);
  return value;
}

function usageOf(value) {
  const counts = Object.entries(value ?? {}).filter(([key, count]) =>
    ["inputTokens", "outputTokens", "cachedInputTokens", "reasoningTokens"].includes(key) &&
    Number.isSafeInteger(count) && count >= 0);
  return counts.length ? Object.fromEntries(counts) : null;
}

function safeError(error) {
  return {
    code: KNOWN_ERRORS.has(error?.code) ? error.code : "inference-failed",
    ...(Number.isInteger(error?.status) && error.status >= 100 && error.status <= 599
      ? { status: error.status } : {}),
  };
}

function safeProviderMetadata(value) {
  if (!value) return null;
  const count = field => Number.isSafeInteger(value[field]) && value[field] >= 0 ? value[field] : null;
  return {
    model: typeof value.model === "string" && /^[a-zA-Z0-9._-]{1,120}$/.test(value.model) ? value.model : null,
    completed: value.completed === true,
    hitOutputLimit: value.hitOutputLimit === true,
    cachedTokens: count("cachedTokens"),
    cacheWriteTokens: count("cacheWriteTokens"),
    reasoningTokens: count("reasoningTokens"),
  };
}

function recordModelIdentity(seat, returnedModel) {
  const identity = seat.modelIdentity;
  const requestedModel = seat.model;
  let relation = "exact";
  if (returnedModel == null) {
    relation = "missing";
    identity.missingCalls++;
  } else if (returnedModel !== requestedModel) {
    const prefix = requestedModel + "-";
    // The date-shaped suffix records an observed variant. It cannot establish
    // that the requested ID was pinned to this snapshot.
    if (returnedModel.startsWith(prefix) && /^\d{4}-\d{2}-\d{2}$/.test(returnedModel.slice(prefix.length))) {
      relation = "resolved-variant";
      identity.resolvedVariantCalls++;
    } else {
      relation = "unexpected";
      identity.unexpectedCalls++;
    }
  }
  const changed = returnedModel != null && identity.lastReturnedModel != null &&
    identity.lastReturnedModel !== returnedModel;
  if (changed) identity.changedCalls++;
  if (returnedModel != null) {
    identity.lastReturnedModel = returnedModel;
    if (!seat.responseModels.includes(returnedModel)) seat.responseModels.push(returnedModel);
  }
  identity.resolvedModel = seat.responseModels.length === 1 ? seat.responseModels[0] : null;
  if (identity.changedCalls) identity.status = "changed";
  else if (identity.unexpectedCalls) identity.status = "unexpected";
  else if (identity.missingCalls) identity.status = "missing";
  else if (identity.resolvedVariantCalls) identity.status = "resolved-variant";
  else identity.status = "pinned";
  return { requestedModel, returnedModel, relation, changed };
}

function safeDecisionResult(result, decision) {
  if (Array.isArray(result?.placements)) {
    return { placements: result.placements.map(({ node, roadTo }) => ({ node, roadTo })) };
  }
  if (Array.isArray(result?.actions)) {
    const { board, choices } = decision;
    const allowed = new Set(choices?.map(({ id }) => id));
    // Future steps may reference known board targets absent from the current menu.
    allowed.add("end").add("buyDev");
    for (const edge of board.edgeIds) allowed.add(`road:${edge}`);
    for (const { nodeIds } of board.landTiles) {
      for (const node of nodeIds) allowed.add(`settlement:${node}`).add(`city:${node}`);
    }
    for (const give of STANDARD_RESOURCES) {
      for (const receive of STANDARD_RESOURCES) allowed.add(`trade:${give}:${receive}`);
    }
    for (const type of DEV_CARD_TYPES) {
      if (type !== "victoryPoint") allowed.add(`play:${type}`);
    }
    return { actions: result.actions.map(id => allowed.has(id) ? id : null) };
  }
  if (Array.isArray(result?.discardCounts)) return { discardCounts: result.discardCounts };
  return { choice: decision.choices?.find(({ id }) => id === result?.choiceID)?.id ?? null };
}

function recordUsage(totals, usage) {
  for (const [key, count] of Object.entries(usage ?? {})) {
    totals[key] = (totals[key] ?? 0) + count;
  }
}

const elapsedMs = started => Math.round(performance.now() - started);
const fingerprint = value => createHash("sha256").update(JSON.stringify(value)).digest("hex");

async function hashFile(file) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest("hex");
}

async function createNativeClient(env) {
  if (env.SG004_SHA !== SG004_SHA) throw new Error("SG004_SHA must identify the historical 004 checkpoint.");
  if (env.SG004_OBS != null && env.SG004_OBS !== "2") throw new Error("Checkpoint 004 requires SG004_OBS=2.");
  const modelPath = await realpath(required(env.SG004_PATH, "SG004_PATH"));
  const workerPath = await realpath(required(env.SG004_WORKER, "SG004_WORKER"));
  await access(workerPath, constants.X_OK);
  const [sha256, workerSha256] = await Promise.all([hashFile(modelPath), hashFile(workerPath)]);
  if (sha256 !== SG004_SHA) throw new Error("SG004_PATH content does not match the historical 004 SHA-256.");
  const client = new SettleGraphV2Client({
    modelPath, workerPath,
    expectedModel: { sha256, observationVersion: 2 },
    logger: {},
    // The local worker needs no provider credentials.
    spawnImpl: (command, args, options) => spawn(command, args, {
      ...options, env: { PATH: process.env.PATH ?? "" },
    }),
  });
  try {
    const health = await client.start();
    return { client, identity: { sha256, workerSha256, contract: health.contract } };
  } catch (error) {
    client.close();
    throw error;
  }
}

function validateRun({ models, seed, outDir, env }) {
  if (models?.length !== 2 || models.some(model => !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,119}$/.test(model ?? ""))) {
    throw new Error("Specify two exact OpenAI model IDs or 004.");
  }
  if (typeof seed !== "string" || !seed.length || seed.length > 128) {
    throw new Error("Specify a nonempty seed of at most 128 characters.");
  }
  const output = resolve(required(outDir, "OUT_DIR"));
  const seatCalls = Number(env.DUEL_SEAT_CALLS ?? "120");
  if (!Number.isSafeInteger(seatCalls) || seatCalls < 1 || seatCalls > Number.MAX_SAFE_INTEGER / 2) {
    throw new Error("DUEL_SEAT_CALLS must be a positive integer.");
  }
  const reasoningEffort = env.DUEL_REASONING_EFFORT ?? "low";
  if (!["low", "medium", "high"].includes(reasoningEffort)) {
    throw new Error("DUEL_REASONING_EFFORT must be low, medium, or high.");
  }
  const requestedProtocols = env.DUEL_PROTOCOLS?.split(",").map(value => value.trim()) ??
    models.map(model => model === NATIVE_ID ? "native" : "v7");
  if (requestedProtocols.length !== SEATS.length || requestedProtocols.some((value, i) =>
    models[i] === NATIVE_ID ? value !== "native" : !["v6", "v7"].includes(value))) {
    throw new Error("DUEL_PROTOCOLS must list each seat as v6 or v7 for a hosted model, or native for 004.");
  }
  const protocols = requestedProtocols.map(value => value === "native" ? null :
    value === "v6" ? BASELINE_DUEL_PROTOCOL_VERSION : DUEL_PROTOCOL_VERSION);
  const labels = models.map((model, i) => model === NATIVE_ID ? "SettleGraph 004" : `${model} (${requestedProtocols[i]})`);
  return { output, seatCalls, reasoningEffort, protocols, labels };
}

function chooseMatchSeats(models, labels, matchID, authEnv) {
  return Object.fromEntries(SEATS.map(playerID => {
    const model = models[playerID];
    const hosted = model !== NATIVE_ID;
    const botKey = hosted ? `llm:openai:${model}` : NATIVE_BOT_KEY;
    const data = {
      botKey, participantType: "bot", isBot: true,
      ...(hosted ? {
        llmOwnerAccountId: HOST_ACCOUNT,
        llmSignature: signLlmSeat({ matchID, playerID, botKey, accountId: HOST_ACCOUNT }, authEnv),
      } : {}),
    };
    return [playerID, {
      id: Number(playerID), name: labels[playerID],
      credentials: randomBytes(24).toString("hex"),
      data,
    }];
  }));
}

function openArtifacts(output) {
  const traceFd = openSync(join(output, "trace.jsonl"), "wx", 0o600);
  const progressPath = join(output, "progress.json");
  function writeJson(path, value, flag) {
    const fd = openSync(path, flag, 0o600);
    try {
      writeFileSync(fd, JSON.stringify(value, null, 2) + "\n");
      fdatasyncSync(fd);
    } finally { closeSync(fd); }
  }
  return {
    trace(type, fields = {}) {
      writeFileSync(traceFd, JSON.stringify({ type, time: new Date().toISOString(), ...fields }) + "\n");
      fdatasyncSync(traceFd);
    },
    progress(snapshot) {
      const tempPath = join(output, ".progress-tmp");
      writeJson(tempPath, snapshot, "w");
      renameSync(tempPath, progressPath);
    },
    summarize(summary) { writeJson(join(output, "summary.json"), summary, "wx"); },
    close() { closeSync(traceFd); },
  };
}

export async function runDuel({
  models, seed, outDir, env = process.env, requestChoice, signal, tableTalkStyle = "competitive",
} = {}) {
  const { output, seatCalls, reasoningEffort, protocols, labels } = validateRun({ models, seed, outDir, env });
  if (!["competitive", "exhibition"].includes(tableTalkStyle)) throw new Error("Invalid table talk style.");
  const fixtureMode = typeof requestChoice === "function";
  const hostedModels = models.filter(model => model !== NATIVE_ID);
  const requestTimeoutMs = reasoningEffort === "low" ? 20_000 : 60_000;
  const started = performance.now();
  const matchID = randomUUID();
  const stats = Object.fromEntries(SEATS.map(playerID => [playerID, {
    model: models[playerID], protocol: protocols[playerID], label: labels[playerID],
    decisions: 0, providerCalls: 0, providerFailures: 0, providerDenied: 0,
    transportProfile: models[playerID] === NATIVE_ID ? "native" :
      fixtureMode ? "fixture" : getLlmTransportProfile({ provider: "openai", model: models[playerID] }),
    consecutiveFailures: 0, fallbacks: 0, moves: 0, usage: {}, responseModels: [],
    interaction: {
      notesRead: 0, noteUpdatesProposed: 0, noteInitializations: 0, noteRevisions: 0, noteClears: 0,
      tableTalkProposed: 0, tableTalkApplied: 0,
    },
    modelIdentity: models[playerID] === NATIVE_ID ? null : {
      status: "unobserved", resolvedModel: null, lastReturnedModel: null,
      missingCalls: 0, unexpectedCalls: 0, changedCalls: 0, resolvedVariantCalls: 0,
    },
  }]));

  await mkdir(dirname(output), { recursive: true });
  await mkdir(output, { mode: 0o700 });
  const { trace, progress, summarize, close: closeTrace } = openArtifacts(output);
  let native;
  let registration;
  let botManager;
  let state;
  let boardFingerprint;
  let randomFingerprint;
  let dispatchContext;
  let stopReason;
  let dispatches = 0;
  let requestSequence = 0;
  let providerChoice = requestChoice;
  const hostedRequests = new Map();
  const context = (before, playerID) => ({
    playerID, model: models[playerID], protocol: protocols[playerID], stateID: before._stateID, turn: before.ctx.turn,
    stage: resolveStageKey(before),
  });
  const stop = (code, fields = {}) => { stopReason ??= { code, ...fields }; };
  const mode = fixtureMode ? "fixture" : hostedModels.length ? "live" : "native";
  const hostedProtocols = [...new Set(protocols.filter(Boolean))];
  const start = {
    matchID, seed, models, seatCalls, mode, setup: SETUP, runtimeVersion: CURRENT_RUNTIME_VERSION,
    protocol: hostedProtocols.length > 1 ? "mixed" : hostedProtocols[0] ?? null, protocols, labels, traceVersion: 2,
    tableTalkStyle: hostedModels.length ? tableTalkStyle : null,
    reasoningEffort: hostedModels.length ? reasoningEffort : null,
    maxOutputTokens: hostedModels.length ? getLlmMaxOutputTokens({ provider: "openai", reasoningEffort }) : null,
    requestTimeoutMs: hostedModels.length ? requestTimeoutMs : null,
    ...(hostedModels.length && !fixtureMode ? { deadline: env.DUEL_DEADLINE ?? null } : {}),
  };
  const recordProgress = (pendingDecision = null) => progress({
    ...start,
    status: "running",
    dispatches,
    version: state?.()._stateID ?? null,
    pendingDecision,
    seats: stats,
  });
  const abort = () => {
    if (signal?.aborted) stop("interrupted");
    return Boolean(stopReason);
  };

  async function logHostedDecision(config, decision, options) {
    const before = state();
    const playerID = decision.position.self.id;
    const seat = stats[playerID];
    const base = { ...context(before, playerID), requestId: ++requestSequence, transportProfile: seat.transportProfile };
    const prepared = prepareModelDecision(decision);
    const input = JSON.parse(prepared.input);
    const { privateNote, ...tracePosition } = input.position;
    const noteIncluded = typeof privateNote === "string" && privateNote.length > 0;
    // Keep the seat observation for local diagnostics and redact the private note before writing.
    trace("decision.request", {
      ...base, controller: "openai", format: prepared.name,
      input: Object.hasOwn(input.position, "privateNote")
        ? JSON.stringify({ ...input, position: tracePosition }) : prepared.input,
      ...(decision.protocol === DUEL_PROTOCOL_VERSION ? { noteIncluded } : {}),
    });
    seat.decisions++;
    const origin = { requestId: base.requestId, originStateID: base.stateID };
    hostedRequests.set(playerID, origin);
    dispatchContext.decisionRef = base.requestId;
    recordProgress(base);
    const begun = performance.now();
    let responseMetadata;
    function submittedResult(rawUsage) {
      seat.providerCalls++;
      if (noteIncluded) seat.interaction.notesRead++;
      const usage = usageOf(rawUsage);
      recordUsage(seat.usage, usage);
      return {
        submitted: true, latencyMs: elapsedMs(begun), usage,
        provider: responseMetadata ?? null,
        modelIdentity: recordModelIdentity(seat, responseMetadata?.model ?? null),
      };
    }
    let result;
    try {
      result = await providerChoice(config, decision, {
        ...options,
        timeoutMs: requestTimeoutMs,
        signal: signal ? AbortSignal.any([signal, ...(options?.signal ? [options.signal] : [])]) : options?.signal,
        onResponseMetadata(raw) {
          responseMetadata = safeProviderMetadata(raw);
        },
      });
    } catch (error) {
      const failure = safeError(error);
      const stopProvider = STOP_PROVIDER_CODES.has(failure.code);
      const submitted = error?.submitted !== false && (error?.submitted === true || !stopProvider);
      let receipt;
      if (submitted) {
        receipt = submittedResult(error?.usage);
        seat.providerFailures++;
        seat.consecutiveFailures++;
      } else {
        seat.providerDenied++;
        receipt = { submitted: false, latencyMs: elapsedMs(begun), usage: null };
      }
      trace("decision.result", { ...base, ...receipt, failure });
      if (!abort()) {
        if (stopProvider) stop(failure.code, base);
        else if (!submitted) stop("provider-not-submitted", { ...base, failure });
        else if (STOP_HTTP_STATUSES.has(failure.status)) stop("provider-unavailable", { ...base, failure });
        else if (seat.consecutiveFailures >= MAX_CONSECUTIVE_PROVIDER_FAILURES) {
          stop("provider-failure-limit", { ...base, failure });
        }
      }
      throw error;
    }
    seat.consecutiveFailures = 0;
    let interaction;
    if (decision.protocol === DUEL_PROTOCOL_VERSION) {
      const changed = typeof result?.privateNote === "string" && result.privateNote !== privateNote;
      const noteChange = !changed ? null : !result.privateNote ? "clear" : noteIncluded ? "revise" : "initialize";
      const talkProposed = typeof result?.tableTalk === "string" && result.tableTalk.trim().length > 0;
      if (noteChange) seat.interaction.noteUpdatesProposed++;
      if (talkProposed) seat.interaction.tableTalkProposed++;
      origin.noteChange = noteChange;
      interaction = { noteChange, talkProposed };
    }
    trace("decision.result", {
      ...base, ...submittedResult(result?.usage), result: safeDecisionResult(result, decision),
      ...(interaction ? { interaction } : {}),
    });
    return result;
  }

  function observeNativeDecision(client) {
    const decide = client.decide.bind(client);
    client.decide = async options => {
      const { playerId: playerID, state: before } = options;
      const base = { ...context(before, playerID), requestId: ++requestSequence };
      const { board, position, choices, discard } = buildLlmDecision(before, playerID);
      stats[playerID].decisions++;
      dispatchContext.decisionRef = base.requestId;
      // The in-process runner records a seat-view projection, excluding the
      // privileged snapshot passed to the local native observation builder.
      trace("decision.request", { ...base, controller: "native", analysisView: { board, position, choices, discard } });
      const begun = performance.now();
      try {
        const result = await decide(options);
        trace("decision.result", { ...base, latencyMs: elapsedMs(begun), result: { plannedMoves: result.plannedMoves } });
        dispatchContext.selected = {
          source: "model-first-step", kind: "native",
          requestId: base.requestId, originStateID: base.stateID,
        };
        return result;
      } catch (error) {
        trace("decision.result", { ...base, latencyMs: elapsedMs(begun), failure: { code: "native-worker-failed" } });
        stop("native-worker-failed", base);
        throw error;
      }
    };
  }

  class RecordingBotManager extends BotManager {
    async chooseMoves(before, playerID, id) {
      if (abort()) return [];
      const moves = await super.chooseMoves(before, playerID, id);
      return abort() ? [] : moves;
    }
  }

  class RecordingMaster extends Master {
    async onUpdate(action, stateID, id, playerID) {
      const before = state();
      const result = await super.onUpdate(action, stateID, id, playerID);
      const after = state();
      const seat = stats[playerID];
      const dispatchedArgs = action.payload.args;
      const args = dispatchedArgs.at(-1)?.settlehexTableTalk === undefined ? dispatchedArgs : dispatchedArgs.slice(0, -1);
      const selected = dispatchContext.selected;
      const base = {
        ...context(before, playerID), move: action.payload.type,
        args, decisionRef: selected?.requestId ?? dispatchContext.decisionRef ?? null,
        decisionKind: selected?.kind ?? null,
        decisionStateID: selected?.originStateID ?? null,
      };
      if (result?.error || after._stateID !== before._stateID + 1) {
        trace("move.rejected", base);
        stop("move-rejected", { ...context(before, playerID), move: base.move });
        return { error: "recorded move rejected" };
      }
      const fallback = dispatchContext.fallback;
      const nativeTail = selected?.kind === "native" && before._stateID > selected.originStateID;
      const source = fallback ? "fallback" :
        nativeTail ? "plan-continuation" : selected?.source ?? "forced";
      const beforeDecision = buildLlmDecision(before, playerID);
      const { position, choices, opening, discard } = beforeDecision;
      const turnOptions = getTurnOptions(position, choices);
      const legalChoices = turnOptions
        ? Array.from(turnOptions, ([id, { choice }]) => ({ id, ...choice }))
        : choices.map((choice, index) => ({ id: opening ? null : `A${index + 1}`, ...choice }));
      seat.moves++;
      if (fallback) seat.fallbacks++;
      const noteChange = source === "model-first-step" ? selected?.noteChange : null;
      if (noteChange === "initialize") seat.interaction.noteInitializations++;
      if (noteChange === "revise") seat.interaction.noteRevisions++;
      if (noteChange === "clear") seat.interaction.noteClears++;
      const eventCount = (after.G.gameLogSeq ?? 0) - (before.G.gameLogSeq ?? 0);
      const gameLog = eventCount > 0 ? after.G.gameLog.slice(-eventCount) : [];
      const tableTalk = gameLog.find(event => event.type === "table:talk" && String(event.actorId) === playerID)?.data?.text;
      if (tableTalk) seat.interaction.tableTalkApplied++;
      const events = eventCount > 0 ? buildLlmPosition({
        ...after,
        G: { ...after.G, gameLog },
      }, playerID).events : [];
      trace("move.applied", {
        ...base, nextStateID: after._stateID,
        source,
        ...(noteChange ? { noteChange } : {}),
        ...(tableTalk ? { tableTalk } : {}),
        before: position,
        legalChoices,
        ...(opening ? { legalOpening: opening } : {}),
        ...(discard ? { legalDiscard: discard } : {}),
        after: {
          publicVP: Object.fromEntries(SEATS.map(seat => [seat, getPublicVictoryPoints(after.G.core, seat)])),
          events,
        },
        ...(fallback ? { fallback } : {}),
      });
      return result;
    }
  }

  try {
    trace("run.start", start);
    recordProgress();
    if (abort()) return finish();
    if (hostedModels.length && !fixtureMode) {
      required(env.OPENAI_API_KEY, "OPENAI_API_KEY");
      const { createDuelBudget } = await import("./duel-budget.mjs");
      const budget = await createDuelBudget({
        ledgerPath: required(env.DUEL_LEDGER, "DUEL_LEDGER"),
        limitUsd: Number(env.DUEL_MAX_USD),
        deadline: env.DUEL_DEADLINE,
      });
      providerChoice = (config, decision, options) => budget.requestChoice(config, decision, options);
    }
    if (models.includes(NATIVE_ID)) {
      native = await createNativeClient(env);
      trace("native.preflight", native.identity);
      observeNativeDecision(native.client);
    }
    const authEnv = {
      SETTLEHEX_LLM_ACCOUNT_IDS: HOST_ACCOUNT,
      SETTLEHEX_LLM_OPPONENTS: JSON.stringify(hostedModels.map(model => ({
        provider: "openai", model, displayName: model.slice(0, 48), reasoningEffort,
      }))),
      SETTLEHEX_LLM_SEAT_SECRET: randomBytes(32).toString("hex"),
      OPENAI_API_KEY: fixtureMode ? "local-fixture" : env.OPENAI_API_KEY,
    };
    const metadata = { gameName: "catan", unlisted: true, players: chooseMatchSeats(models, labels, matchID, authEnv) };
    const game = { ...ServerCatan, seed };
    const transport = { init() {}, pubSub: { publish() {} } };
    const local = Server({ games: [game], transport, origins: [] });
    const { db } = local;
    const initialState = InitializeGame({ game, numPlayers: SEATS.length, setupData: SETUP });
    db.createMatch(matchID, { initialState, metadata });
    state = () => db.fetch(matchID, { state: true }).state;
    boardFingerprint = fingerprint(buildLlmBoard(initialState.G.coreTopology, initialState.G.core.ruleset));
    randomFingerprint = fingerprint(initialState.plugins.random.data);
    const manager = new LlmBotManager({
      getConfig(key) {
        const config = getLlmBotConfig(key, authEnv);
        return config && tableTalkStyle === "exhibition" ? { ...config, tableTalkStyle } : config;
      },
      protocol: ({ playerID }) => protocols[playerID],
      requestChoice: logHostedDecision,
      onMoveSelected({ playerID, source, kind, originStateID }) {
        const origin = hostedRequests.get(playerID);
        if (source === "forced") {
          hostedRequests.delete(playerID);
          dispatchContext.selected = { source, kind, originStateID };
        } else if (origin && origin.originStateID === originStateID) {
          dispatchContext.selected = { source, kind, ...origin };
        } else {
          stop("unmapped-model-decision", dispatchContext.base);
        }
      },
      maxRequestsPerMatch: seatCalls * hostedModels.length,
      logger: { info(message, info) {
        if (message !== "LLM turn plan interrupted" && message !== "LLM opening plan interrupted") return;
        const origin = hostedRequests.get(info.playerID);
        hostedRequests.delete(info.playerID);
        trace("plan.interrupted", {
          ...info,
          decisionKind: message === "LLM turn plan interrupted" ? "turn" : "opening",
          decisionRef: origin && origin.originStateID === info.originStateID ? origin.requestId : null,
        });
      } },
    });
    botManager = new RecordingBotManager({
      settleGraphV2Manager: native ? new SettleGraphV2BotManager({ client: native.client }) : null,
      llmManager: manager, env: authEnv,
      logger: { warn(message, info) {
        const reason = KNOWN_ERRORS.has(info?.reason) ? info.reason :
          message.startsWith("SettleGraph") ? "native-fallback" : "unavailable";
        dispatchContext.fallback = reason;
        trace("fallback.proposed", { ...dispatchContext.base, reason, applied: false });
        if (reason === "request-limit" || reason === "config-unavailable" || reason === "native-fallback") {
          stop(reason, dispatchContext.base);
        }
      } },
    });
    botManager.syncMatchBots(matchID, metadata);
    registration = SEATS.map(playerID => ({
      playerID, model: models[playerID], protocol: protocols[playerID], label: labels[playerID],
      botKey: metadata.players[playerID].data.botKey,
      registered: botManager.isBotPlayerForMatch(matchID, playerID),
      hostedSeatVerified: botManager.isLlmPlayerForMatch(matchID, playerID),
    }));
    if (registration.some(seat => !seat.registered || seat.hostedSeatVerified !== (seat.model !== NATIVE_ID))) {
      stop("seat-registration-failed");
    }
    trace("match.ready", { boardFingerprint, randomFingerprint, seats: registration });

    async function dispatch(playerID) {
      const before = state();
      dispatchContext = { base: context(before, playerID) };
      dispatches++;
      await dispatchMatchUpdate({
        serverInstance: local, botManager, game, matchID, move: "autoBot", playerID,
        MasterClass: RecordingMaster,
        logger: { error() { stop("dispatch-failed", dispatchContext.base); } },
      });
      if (!abort() && state()._stateID <= before._stateID) stop("no-progress", dispatchContext.base);
      if (!stopReason) recordProgress();
    }

    for (const seat of SEATS) {
      if (abort()) break;
      await dispatch(seat);
    }
    while (!abort() && !state().ctx.gameover && dispatches < MAX_DISPATCHES) {
      const current = state();
      const [actor] = getStagePlayers(current);
      if (!SEATS.includes(actor)) {
        stop("no-active-seat", { stateID: current._stateID, turn: current.ctx.turn });
        break;
      }
      await dispatch(actor);
    }
    if (!stopReason && !state().ctx.gameover) stop("dispatch-limit");
  } catch (error) {
    const failure = safeError(error);
    stop(STOP_PROVIDER_CODES.has(failure.code) ? failure.code : state ? "run-failed" : "startup-failed");
    trace("run.error", { failure });
    if (!state && stopReason.code === "startup-failed") {
      // Startup failures involve operator configuration only. Print a bounded
      // message for diagnostics while keeping provider payloads out of traces.
      const diagnostic = error instanceof Error ? error.message : "Unknown startup error.";
      process.stderr.write(`Duel startup: ${diagnostic.split("\n")[0].slice(0, 240)}\n`);
    }
  }

  return await finish();

  async function finish() {
    try {
      botManager?.close();
      if (!botManager) native?.client.close();
      const finalState = state?.();
      const gameover = finalState?.ctx.gameover;
      const winnerId = gameover?.winnerId ?? null;
      const complete = !stopReason && SEATS.includes(winnerId) && gameover?.reason === "victoryPoints";
      const comparisonEligible = complete && !fixtureMode && tableTalkStyle === "competitive" && Object.values(stats).every(seat =>
        seat.fallbacks === 0 && seat.providerFailures === 0 && seat.providerDenied === 0 &&
        (seat.model === NATIVE_ID || seat.modelIdentity.status === "pinned"));
      const summary = {
        ...start,
        status: complete ? "completed" : "partial",
        comparisonEligible,
        stop: complete ? null : stopReason ?? { code: "no-victory-result" },
        winnerId: complete ? winnerId : null,
        winnerModel: complete ? models[winnerId] : null,
        winnerProtocol: complete ? protocols[winnerId] : null,
        reason: gameover?.reason ?? null,
        turns: finalState?.ctx.turn ?? null,
        version: finalState?._stateID ?? null,
        boardFingerprint: boardFingerprint ?? null,
        randomFingerprint: randomFingerprint ?? null,
        native: native?.identity ?? null,
        registration: registration ?? null,
        dispatches, elapsedMs: elapsedMs(started),
        seats: Object.fromEntries(SEATS.map(playerID => [playerID, {
          ...stats[playerID],
          trueVP: finalState ? getVictoryPoints(finalState.G.core, playerID) : null,
          publicVP: finalState ? getPublicVictoryPoints(finalState.G.core, playerID) : null,
        }])),
      };
      trace("run.end", summary);
      summarize(summary);
      progress(summary);
      return summary;
    } finally {
      closeTrace();
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [model0, model1, seed, outDir, ...extra] = process.argv.slice(2);
  const [flag, tableTalkStyle] = extra;
  const validExtras = extra.length === 0 || (extra.length === 2 && flag === "--table-talk");
  if (!model0 || !model1 || !seed || !outDir || !validExtras) {
    process.stderr.write("Usage: node scripts/bots/run-duel.mjs MODEL0 MODEL1 SEED OUT_DIR [--table-talk exhibition]\n");
    process.exitCode = 1;
  } else {
    const controller = new AbortController();
    const interrupt = () => controller.abort();
    process.once("SIGINT", interrupt);
    process.once("SIGTERM", interrupt);
    try {
      const summary = await runDuel({
        models: [model0, model1], seed, outDir, signal: controller.signal, tableTalkStyle,
      });
      console.log(JSON.stringify(summary));
      if (summary.status !== "completed") process.exitCode = 1;
    } catch (error) {
      process.stderr.write(`${error?.message ?? "Duel could not start."}\n`);
      process.exitCode = 1;
    } finally {
      process.off("SIGINT", interrupt);
      process.off("SIGTERM", interrupt);
    }
  }
}
