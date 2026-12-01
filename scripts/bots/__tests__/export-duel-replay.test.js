import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { getNotationSeatNames } from "../../../lib/replays/notationReplay.js";
import { buildSeatNames } from "../export-duel-replay.mjs";

const cli = fileURLToPath(new URL("../export-duel-replay.mjs", import.meta.url));
const summary = {
  status: "completed",
  seed: "export-fixture",
  setup: { modeId: "duel", rulesetId: "duel", boardSourceId: "settlegraph-v2-native-v1" },
  models: ["future.model-2026", "004"],
  matchID: "fixture",
  winnerId: "0",
  version: 1,
};

async function withGame(metadata, trace, check) {
  const directory = await mkdtemp(join(tmpdir(), "settlehex-duel-export-"));
  try {
    await writeFile(join(directory, "summary.json"), JSON.stringify(metadata));
    await writeFile(join(directory, "trace.jsonl"), trace);
    const output = join(directory, "result.han.json");
    const run = () => spawnSync(process.execPath, [cli, directory, output], { encoding: "utf8" });
    await check(run, output);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

function completeTrace(...moves) {
  return [{ ...summary, type: "run.start" }, ...moves, { ...summary, type: "run.end" }]
    .map(row => JSON.stringify(row)).join("\n") + "\n";
}

it("refuses a partial result and leaves no destination", async () => {
  await withGame({ ...summary, status: "partial" }, "", async (run, output) => {
    const result = run();
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/completed duel/);
    await expect(readFile(output)).rejects.toMatchObject({ code: "ENOENT" });
  });
});

it("refuses a completed summary paired with a damaged trace without printing its contents", async () => {
  await withGame(summary, '{"type":"secret provider message', async (run, output) => {
    const result = run();
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/invalid JSON at trace line 1/);
    expect(result.stderr).not.toContain("secret provider message");
    await expect(readFile(output)).rejects.toMatchObject({ code: "ENOENT" });
  });
});

it("requires a verified end of the trace and preserves an existing destination", async () => {
  const start = JSON.stringify({ ...summary, type: "run.start" });
  await withGame(summary, start + "\n", async (run, output) => {
    const result = run();
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/completed trace/);
    await writeFile(output, "already here");
    const retry = run();
    expect(retry.status).toBe(1);
    await expect(readFile(output, "utf8")).resolves.toBe("already here");
  });
});

it("requires an actual victory even when both recorded files claim completion", async () => {
  const opening = {
    type: "move.applied", stateID: 0, nextStateID: 1, playerID: "0", move: "readyUp", args: [],
  };
  await withGame(summary, completeTrace(opening), async (run, output) => {
    const result = run();
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/reconstructed game does not match/);
    await expect(readFile(output)).rejects.toMatchObject({ code: "ENOENT" });
  });
});

it("refuses an unverified public remark hidden in the original move arguments", async () => {
  const opening = {
    type: "move.applied", stateID: 0, nextStateID: 1, playerID: "0", move: "readyUp",
    args: [{ settlehexTableTalk: "unverified" }],
  };
  await withGame(summary, completeTrace(opening), async (run, output) => {
    const result = run();
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/invalid applied move/);
    expect(result.stderr).not.toContain("unverified");
    await expect(readFile(output)).rejects.toMatchObject({ code: "ENOENT" });
  });
});

it.each(["model\nname", "model\n"])("rejects control characters in model ID %j", async model => {
  await withGame({ ...summary, models: [model, "004"] }, "", async (run, output) => {
    const result = run();
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/invalid duel seed, setup, or model IDs/);
    await expect(readFile(output)).rejects.toMatchObject({ code: "ENOENT" });
  });
});

it("round-trips a long future model and keeps native 004 free of the hosted suffix", () => {
  const firstModel = "future.model-name-with-a-very-long-variant-2026";
  const models = [firstModel, "004"];
  const players = ["1", "2"];
  const seatNames = buildSeatNames({
    models,
    protocol: "settlehex-duel/7",
    seats: { "0": { protocol: "settlehex-duel/7" }, "1": { protocol: null } },
  }, players);
  expect(getNotationSeatNames({ players, annotations: { seatNames } }))
    .toEqual([firstModel.slice(0, 35) + " (v7)", "SettleGraph 004"]);
});

it("distinguishes protocols of the same model on both seats", () => {
  const players = ["1", "2"];
  const seatNames = buildSeatNames({
    models: ["gpt-6-luna", "gpt-6-luna"],
    protocols: ["settlehex-duel/6", "settlehex-duel/7"],
  }, players);
  expect(getNotationSeatNames({ players, annotations: { seatNames } })).toEqual(["Luna (v6)", "Luna (v7)"]);
});
