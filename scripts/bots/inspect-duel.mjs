import { createReadStream } from "node:fs";
import { readFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

const SEATS = ["0", "1"];
const TOKEN_FIELDS = ["inputTokens", "outputTokens", "cachedInputTokens", "cacheWriteTokens", "reasoningTokens"];
const PROVIDER_TOKEN_FIELDS = {
  cachedInputTokens: "cachedTokens",
  cacheWriteTokens: "cacheWriteTokens",
  reasoningTokens: "reasoningTokens",
};
const SCORING_MOVES = new Set(["placeSettlement", "placeCity"]);

function makeSeat() {
  return {
    score: { trueVP: null, publicVP: null },
    opening: { pips: null, diversity: null, production: {}, placements: [] },
    builds: { openingSettlements: 0, settlements: 0, cities: 0 },
    moves: { applied: 0, rejected: 0, sources: {} },
    decisions: { requests: 0, replies: 0, failures: 0, denied: 0, pending: 0, linked: 0, interruptions: 0 },
    interruptedPlans: [],
    fallbacks: { proposed: {}, applied: {} },
    missedDirectWins: [], endTurnsWithoutLegalSnapshot: 0,
    usage: Object.fromEntries(TOKEN_FIELDS.map(field => [field, null])),
    usageCoverage: Object.fromEntries([["responses", 0], ...TOKEN_FIELDS.map(field => [field, 0])]),
    transportProfile: null,
    responseModels: [],
  };
}

function increment(counts, key) {
  counts[key] = (Object.hasOwn(counts, key) ? counts[key] : 0) + 1;
}

function addProduction(total, production) {
  for (const [resource, pips] of Object.entries(production)) {
    total[resource] = (total[resource] ?? 0) + pips;
  }
}

function productionMetrics(production) {
  return {
    pips: Object.values(production).reduce((total, pips) => total + pips, 0),
    diversity: Object.keys(production).length,
  };
}

function productionByNode(tiles) {
  const nodes = new Map();
  for (const { nodeIds, resource, roll } of tiles) {
    for (const nodeId of nodeIds) {
      if (!nodes.has(nodeId)) nodes.set(nodeId, {});
      if (resource !== "Desert" && Number.isInteger(roll) && roll >= 2 && roll <= 12 && roll !== 7) {
        addProduction(nodes.get(nodeId), { [resource]: 6 - Math.abs(7 - roll) });
      }
    }
  }
  return nodes;
}

function legalMoves(row, sameRevision) {
  if (Array.isArray(row.legalChoices)) return row.legalChoices;
  if (Array.isArray(sameRevision?.analysisView?.choices)) return sameRevision.analysisView.choices;
  if (sameRevision?.view?.turnPlan && Array.isArray(sameRevision.view.choices)) {
    return sameRevision.view.choices.flatMap(([id]) => {
      const match = /^(settlement|city):(\d+)$/.exec(id);
      if (!match) return [];
      return [{ move: match[1] === "city" ? "placeCity" : "placeSettlement", args: [Number(match[2])] }];
    });
  }
  return null;
}

function openingRange(sites, nodes) {
  if (!Array.isArray(sites)) return null;
  const candidates = [...new Set(sites)].map(nodeId => nodes.get(nodeId));
  if (!candidates.length || candidates.some(production => !production)) return null;
  const metrics = candidates.map(productionMetrics);
  const pips = metrics.map(metric => metric.pips);
  const diversity = metrics.map(metric => metric.diversity);
  return { sites: candidates.length, pips: [Math.min(...pips), Math.max(...pips)], diversity: [Math.min(...diversity), Math.max(...diversity)] };
}

function recordBuild(seat, row, sameRevision, nodes) {
  if (row.move === "placeCity") seat.builds.cities++;
  if (row.move !== "placeSettlement" && row.move !== "autoPlaceSettlement") return;
  const event = row.after?.events?.find(event => event.type === "build:settlement" && String(event.actorId) === String(row.playerID));
  if (row.stage !== "placement:settlement" && !event?.data?.initialPlacement) {
    seat.builds.settlements++;
    return;
  }
  seat.builds.openingSettlements++;
  const nodeId = event?.data?.nodeId ?? row.args?.[0] ?? null;
  const choices = legalMoves(row, sameRevision);
  const sites = row.legalOpening?.sites?.map(([id]) => id)
    ?? choices?.filter(choice => choice.move === "placeSettlement").map(choice => choice.args[0])
    ?? sameRevision?.view?.opening?.sites?.map(([id]) => id);
  const production = nodes.get(nodeId);
  if (production) addProduction(seat.opening.production, production);
  seat.opening.placements.push({
    nodeId, stateID: row.stateID, source: row.source ?? "unknown",
    ...(production ? productionMetrics(production) : { pips: null, diversity: null }),
    production: production ?? null,
    legalRange: openingRange(sites, nodes),
  });
}

async function scanTrace(path, accept) {
  let remaining = "";
  let lineNumber = 0;
  for await (const chunk of createReadStream(path, { encoding: "utf8" })) {
    const lines = (remaining + chunk).split("\n");
    remaining = lines.pop();
    for (const line of lines) {
      lineNumber++;
      if (!line.trim()) continue;
      let row;
      try {
        row = JSON.parse(line);
      } catch {
        throw new Error(`Invalid JSON in ${path} at line ${lineNumber}.`);
      }
      accept(row);
    }
  }
  if (remaining.trim()) {
    let row;
    try {
      row = JSON.parse(remaining);
    } catch {
      return true;
    }
    accept(row);
  }
  return false;
}

async function readSummary(path) {
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT" && !(error instanceof SyntaxError)) throw error;
    return null;
  }
}

function latencyStats(durations) {
  if (!durations.length) return null;
  durations.sort((a, b) => a - b);
  const percentile = p => Math.round(durations[Math.ceil(p * durations.length) - 1]);
  return { samples: durations.length, p50: percentile(0.5), p95: percentile(0.95), max: percentile(1) };
}

function recordUsage(seat, row) {
  if (!row.usage && !row.provider) return;
  seat.usageCoverage.responses++;
  const counter = value => Number.isSafeInteger(value) && value >= 0 ? value : null;
  for (const field of TOKEN_FIELDS) {
    const count = counter(row.usage?.[field]) ?? counter(row.provider?.[PROVIDER_TOKEN_FIELDS[field]]);
    if (count === null) continue;
    seat.usage[field] = (seat.usage[field] ?? 0) + count;
    seat.usageCoverage[field]++;
  }
}

export async function inspectDuel(path) {
  const directory = basename(path) === "trace.jsonl" ? dirname(path) : path;
  const seats = Object.fromEntries(SEATS.map(id => [id, makeSeat()]));
  const track = Object.fromEntries(SEATS.map(id => [id, { linked: new Set(), durations: [], request: null }]));
  let started;
  let ready;
  let finished;
  let board;
  let nodes = new Map();
  let latestRevision = null;

  const ignoredPartialLine = await scanTrace(join(directory, "trace.jsonl"), row => {
    if (row.type === "run.start") started = row;
    if (row.type === "match.ready") ready = row;
    if (row.type === "run.end") finished = row;
    if (!Object.hasOwn(seats, row.playerID)) return;
    const seat = seats[row.playerID];
    const tracking = track[row.playerID];
    if (row.type === "decision.request" || row.type === "decision.result") {
      seat.transportProfile = row.transportProfile ?? seat.transportProfile;
    }

    if (row.type === "decision.request") {
      seat.decisions.requests++;
      const view = typeof row.input === "string" ? JSON.parse(row.input) : row.input;
      tracking.request = { stateID: row.stateID, view, analysisView: row.analysisView };
      const observed = view?.board ?? row.analysisView?.board;
      if (!board && observed) {
        board = observed;
        nodes = productionByNode(board.landTiles ?? []);
      }
    }
    if (row.type === "decision.result") {
      if (row.submitted === false) seat.decisions.denied++;
      else if (row.failure) seat.decisions.failures++;
      else seat.decisions.replies++;
      if (row.submitted !== false && Number.isFinite(row.latencyMs)) tracking.durations.push(row.latencyMs);
      recordUsage(seat, row);
      const model = row.provider?.model;
      if (model && !seat.responseModels.includes(model)) seat.responseModels.push(model);
    }
    if (row.type === "plan.interrupted") {
      seat.decisions.interruptions++;
      seat.interruptedPlans.push({
        stateID: row.stateID, originStateID: row.originStateID ?? null,
        decisionRef: row.decisionRef ?? null, kind: row.decisionKind ?? null,
      });
    }
    if (row.type === "fallback.proposed") increment(seat.fallbacks.proposed, row.reason ?? "unknown");
    if (row.type === "move.rejected") seat.moves.rejected++;
    if (row.type !== "move.applied") return;

    const source = row.source ?? "unknown";
    seat.moves.applied++;
    increment(seat.moves.sources, source);
    if (row.decisionRef != null && source !== "fallback") tracking.linked.add(row.decisionRef);
    if (source === "fallback") increment(seat.fallbacks.applied, row.fallback ?? "unknown");
    latestRevision = row.nextStateID ?? latestRevision;
    for (const id of SEATS) seats[id].score.publicVP = row.after?.publicVP?.[id] ?? seats[id].score.publicVP;

    const sameRevision = tracking.request?.stateID === row.stateID ? tracking.request : null;
    recordBuild(seat, row, sameRevision, nodes);
    const beforeVP = row.before?.self?.victoryPoints;
    const target = board?.rules?.victoryPointsToWin;
    if ((row.move === "endTurn" || row.move === "autoEndTurn") && Number.isFinite(beforeVP) && beforeVP + 1 >= target) {
      const legal = legalMoves(row, sameRevision);
      if (!legal) seat.endTurnsWithoutLegalSnapshot++;
      const options = legal?.filter(choice => SCORING_MOVES.has(choice.move)).map(({ move, args }) => ({ move, args }));
      if (options?.length) seat.missedDirectWins.push({ stateID: row.stateID, source, options });
    }
  });

  const summary = await readSummary(join(directory, "summary.json")) ?? finished;
  for (const id of SEATS) {
    const seat = seats[id];
    seat.model = summary?.models?.[id] ?? started?.models?.[id] ?? null;
    if (summary?.seats?.[id]) {
      seat.score.trueVP = summary.seats[id].trueVP ?? null;
      seat.score.publicVP = summary.seats[id].publicVP ?? seat.score.publicVP;
      seat.transportProfile = summary.seats[id].transportProfile ?? seat.transportProfile;
    }
    const { decisions, opening } = seat;
    decisions.linked = track[id].linked.size;
    decisions.pending = Math.max(0, decisions.requests - decisions.replies - decisions.failures - decisions.denied);
    seat.latency = latencyStats(track[id].durations);
    if (opening.placements.length && opening.placements.every(placement => placement.production)) {
      Object.assign(opening, productionMetrics(opening.production));
    }
  }

  return {
    run: {
      matchID: summary?.matchID ?? started?.matchID ?? null,
      mode: summary?.mode ?? started?.mode ?? null,
      status: summary?.status ?? "running",
      seed: summary?.seed ?? started?.seed ?? null,
      boardFingerprint: summary?.boardFingerprint ?? ready?.boardFingerprint ?? null,
      winnerId: summary?.winnerId ?? null,
      winnerModel: summary?.winnerModel ?? null,
      comparisonEligible: summary?.comparisonEligible ?? null,
      turns: summary?.turns ?? null,
      version: summary?.version ?? latestRevision,
      stop: summary?.stop?.code ?? null,
      ignoredPartialLine,
    },
    seats,
  };
}

const describeCounts = counts => Object.entries(counts).map(([key, count]) => `${key}=${count}`).join(", ") || "none";
const display = value => value ?? "unavailable";

function describeTokens({ usage, usageCoverage }, field, label) {
  if (usage[field] === null) return `${label} unavailable`;
  const total = `${usage[field]} ${label}`;
  const { responses } = usageCoverage;
  return usageCoverage[field] === responses ? total : `${total} on ${usageCoverage[field]}/${responses} responses`;
}

export function formatDuelInspection({ run, seats }) {
  const lines = [`Duel ${run.status}${run.mode ? ` (${run.mode})` : ""}${run.seed == null ? "" : ` · seed ${run.seed}`}`];
  if (run.version !== null) lines.push(`Revision ${run.version}${run.turns === null ? "" : ` · turn ${run.turns}`}`);
  if (run.winnerId !== null) lines.push(`Winner seat ${run.winnerId} (${display(run.winnerModel ?? seats[run.winnerId]?.model)})`);
  if (run.stop) lines.push(`Stop reason ${run.stop}`);
  if (run.comparisonEligible !== null) lines.push(`Comparison eligible ${run.comparisonEligible ? "yes" : "no"}`);
  if (run.ignoredPartialLine) lines.push("Trace has an unfinished trailing line.");
  for (const [id, seat] of Object.entries(seats)) {
    const { opening, score, builds, moves, decisions, fallbacks, usageCoverage, latency } = seat;
    lines.push("", `Seat ${id} · ${display(seat.model)} · ${display(score.trueVP)} total VP · ${display(score.publicVP)} public VP`);
    if (opening.placements.length) {
      lines.push(`  Opening: ${display(opening.pips)} pips, ${display(opening.diversity)} resources (${describeCounts(opening.production)})`);
      for (const { nodeId, stateID, source, pips, diversity, legalRange } of opening.placements) {
        const range = legalRange
          ? `${legalRange.sites} legal sites, ${legalRange.pips.join("–")} pips, ${legalRange.diversity.join("–")} resources`
          : "legal range unavailable";
        lines.push(`    Node ${display(nodeId)} at revision ${stateID} (${source}) has ${display(pips)} pips and ${display(diversity)} resources · ${range}`);
      }
    }
    lines.push(
      `  Scoring builds: ${builds.openingSettlements} opening settlements, ${builds.settlements} later settlements, ${builds.cities} cities`,
      `  Moves: ${moves.applied} applied (${describeCounts(moves.sources)}), ${moves.rejected} rejected`,
      `  Decisions: ${decisions.requests} requested, ${decisions.replies} replied, ${decisions.linked} linked to applied moves, ${decisions.failures} failed, ${decisions.denied} denied, ${decisions.pending} pending`,
      `  Plans interrupted: ${decisions.interruptions}`,
    );
    for (const { stateID, originStateID, decisionRef, kind } of seat.interruptedPlans) {
      const origin = [kind, originStateID === null ? null : `from revision ${originStateID}`, decisionRef === null ? null : `request ${decisionRef}`].filter(Boolean);
      lines.push(`    Revision ${stateID}${origin.length ? ` (${origin.join(", ")})` : ""}`);
    }
    lines.push(
      `  Fallbacks: ${describeCounts(fallbacks.applied)} applied · ${describeCounts(fallbacks.proposed)} proposed`,
      `  End turns one point from victory with a legal settlement or city: ${seat.missedDirectWins.length}`,
    );
    for (const { stateID, source, options } of seat.missedDirectWins) {
      lines.push(`    Revision ${stateID} (${source}): ${options.map(({ move, args }) => `${move} ${args.join(",")}`).join(" · ")}`);
    }
    if (seat.endTurnsWithoutLegalSnapshot) lines.push(`    ${seat.endTurnsWithoutLegalSnapshot} additional match-point end turns have no legal snapshot.`);
    if (latency) lines.push(`  Latency: p50 ${latency.p50} ms · p95 ${latency.p95} ms · max ${latency.max} ms (${latency.samples} replies or failures)`);
    if (usageCoverage.responses) {
      const input = describeTokens(seat, "inputTokens", "input");
      const cached = describeTokens(seat, "cachedInputTokens", "cached");
      const cacheWrites = describeTokens(seat, "cacheWriteTokens", "cache-write tokens");
      const output = describeTokens(seat, "outputTokens", "output");
      const reasoning = describeTokens(seat, "reasoningTokens", "reasoning");
      lines.push(`  Tokens: ${input} (${cached}, ${cacheWrites}) · ${output} (${reasoning})`);
    }
    if (seat.transportProfile) lines.push(`  Transport profile: ${seat.transportProfile}`);
    if (seat.responseModels.length) lines.push(`  Response models: ${seat.responseModels.join(", ")}`);
  }
  return lines.join("\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [path, output, ...extra] = process.argv.slice(2);
  if (!path || path === "--help" || (output && output !== "--json") || extra.length) {
    console.error("Usage: node scripts/bots/inspect-duel.mjs RUN_DIR_OR_TRACE [--json]");
    process.exitCode = path === "--help" ? 0 : 1;
  } else {
    try {
      const report = await inspectDuel(path);
      console.log(output === "--json" ? JSON.stringify(report, null, 2) : formatDuelInspection(report));
    } catch (error) {
      console.error(error.message);
      process.exitCode = 1;
    }
  }
}
