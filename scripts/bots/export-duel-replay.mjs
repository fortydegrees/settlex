import { isDeepStrictEqual } from "node:util";
import { link, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { InitializeGame } from "boardgame.io/dist/cjs/internal.js";
import { exportSettleHexNotationArchive, getVictoryPoints, replayHAN } from "@settlehex/game-core";
import { getRuntimeVersion } from "../../lib/game-runtime/runtimeVersion.js";
import { buildReplayFrames } from "../../lib/server/replays/buildReplayFrames.js";
import { normalizeTableTalk } from "../../lib/shared/tableTalk.js";
import { ServerCatan } from "../../server/serverGame.js";

const SEATS = ["0", "1"];
const PUBLIC_NAMES = new Map([
  ["004", "SettleGraph 004"],
  ["gpt-6-luna", "Luna"],
  ["gpt-6.1-terra", "Terra"],
  ["gpt-6.2-sol", "Sol"],
  ["gpt-6.2-astra", "Astra"],
]);

function insist(condition, message) {
  if (!condition) throw new Error(message);
}

function parse(text, location) {
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`invalid JSON at ${location}`);
  }
}

function readLog(rows, summary) {
  const [start] = rows;
  const end = rows.at(-1);
  const metadata = ["matchID", "models", "seed", "setup", "runtimeVersion"];
  insist(start?.type === "run.start" && end?.type === "run.end" && end.status === "completed",
    "expected a completed trace with start and end records");
  insist(metadata.every(key => isDeepStrictEqual(start[key], summary[key]) &&
    isDeepStrictEqual(end[key], summary[key])) &&
    end.version === summary.version && end.winnerId === summary.winnerId,
    "trace and summary identify different duel results");

  const moves = rows.filter(row => row?.type === "move.applied");
  insist(moves.length === summary.version, "applied move count differs from the final revision");
  const log = moves.map(({ stateID, nextStateID, move, playerID, args, tableTalk }, index) => {
    insist(stateID === index && nextStateID === index + 1,
      `applied move revisions are not contiguous at state ${index}`);
    insist(SEATS.includes(playerID) && typeof move === "string" && Array.isArray(args) &&
      !Object.hasOwn(args.at(-1) ?? {}, "settlehexTableTalk"),
      `invalid applied move at state ${index}`);
    insist(tableTalk === undefined || (typeof tableTalk === "string" &&
      tableTalk.length > 0 && normalizeTableTalk(tableTalk) === tableTalk),
      `invalid public remark at state ${index}`);

    return {
      _stateID: stateID,
      action: {
        type: "MAKE_MOVE",
        payload: { type: move, playerID, args: tableTalk ? [...args, { settlehexTableTalk: tableTalk }] : args },
      },
    };
  });
  return { moves, log };
}

export function buildSeatNames(summary, players) {
  const distinguishProtocol = summary.tableTalkStyle !== "exhibition" || summary.models[0] === summary.models[1];
  const names = summary.models.map((model, id) => {
    const protocol = summary.seats?.[id]?.protocol ?? summary.protocols?.[id] ?? summary.protocol;
    const version = typeof protocol === "string" && /^settlehex-duel\/(\d{1,6})$/.exec(protocol)?.[1];
    const suffix = version && distinguishProtocol && model !== "004" ? ` (v${version})` : "";
    const base = PUBLIC_NAMES.get(model) ?? model;
    return base.slice(0, 40 - suffix.length) + suffix;
  });
  return Object.fromEntries(players.map((seat, index) => [
    seat, names[0] === names[1] ? `${names[index].slice(0, 36).trimEnd()} (${seat})` : names[index],
  ]));
}

async function writeNewReplay(destination, contents) {
  // Publish the finished file in one step, without replacing an existing path.
  const temporary = await mkdtemp(join(dirname(destination), ".duel-replay-"));
  try {
    const file = join(temporary, "replay.han.json");
    await writeFile(file, contents, { mode: 0o600, flag: "wx" });
    await link(file, destination);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}

async function exportDuelReplay(directory, destination) {
  const summary = parse(await readFile(join(directory, "summary.json"), "utf8"), "summary");
  insist(summary?.status === "completed" && SEATS.includes(summary.winnerId) &&
    Number.isSafeInteger(summary.version) && summary.version > 0,
    "expected a completed duel with a winner and final revision");
  insist(typeof summary.seed === "string" && summary.seed &&
    summary.setup && typeof summary.setup === "object" && !Array.isArray(summary.setup) &&
    Array.isArray(summary.models) && summary.models.length === SEATS.length &&
    summary.models.every(model => typeof model === "string" && /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,119}$/.test(model)),
    "invalid duel seed, setup, or model IDs");

  const rawTrace = await readFile(join(directory, "trace.jsonl"), "utf8");
  const rows = rawTrace.trimEnd().split("\n").map((line, index) => parse(line, `trace line ${index + 1}`));
  const { moves, log } = readLog(rows, summary);
  const initialized = InitializeGame({
    game: { ...ServerCatan, seed: summary.seed },
    numPlayers: SEATS.length,
    setupData: summary.setup,
  });
  // Traces recorded before versioning used runtime zero.
  const initialState = {
    ...initialized,
    G: { ...initialized.G, runtimeVersion: getRuntimeVersion(summary) },
  };
  const frames = buildReplayFrames({ initialState, log });
  const finalState = frames.at(-1).state;
  insist(finalState._stateID === summary.version &&
    finalState.ctx.gameover?.winnerId === summary.winnerId &&
    finalState.ctx.gameover.reason === "victoryPoints",
    "reconstructed game does not match the completed duel result");

  const { record } = exportSettleHexNotationArchive({ initialState, log, finalState }, () => frames);
  const final = replayHAN(record).at(-1);
  insist(final.phase === "finished" && final.winner === record.players[Number(summary.winnerId)] &&
    record.players.every((seat, index) => {
      const sourceSeat = SEATS[index];
      const score = getVictoryPoints(finalState.G.core, sourceSeat);
      return final.points[seat] === score && (summary.seats?.[sourceSeat]?.trueVP ?? score) === score;
    }),
    "HAN result differs from the completed duel");

  const remarks = moves.filter(move => move.tableTalk)
    .map(move => [record.players[Number(move.playerID)], move.tableTalk]);
  insist(isDeepStrictEqual((record.annotations?.tableTalk ?? []).map(({ seat, text }) => [seat, text]), remarks),
    "HAN public remarks differ from the accepted move log");
  record.annotations = { ...record.annotations, seatNames: buildSeatNames(summary, record.players) };
  await writeNewReplay(destination, JSON.stringify(record) + "\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [directory, destination, ...extra] = process.argv.slice(2);
  if (!directory || !destination?.endsWith(".han.json") || extra.length > 0) {
    process.stderr.write("Usage: node scripts/bots/export-duel-replay.mjs GAME_DIR OUTPUT.han.json\n");
    process.exitCode = 1;
  } else {
    try {
      await exportDuelReplay(directory, destination);
      process.stdout.write(`Exported completed duel to ${destination}\n`);
    } catch (error) {
      const message = error.code === "EEXIST" ? "output already exists" : error.message;
      process.stderr.write(`Duel replay export failed: ${message}\n`);
      process.exitCode = 1;
    }
  }
}
