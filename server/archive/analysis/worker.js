import { parentPort, workerData } from "node:worker_threads";
import { SettleGraphV2Client } from "../../bots/SettleGraphV2Client.js";
import { analyseArchivedGame } from "./analyseArchivedGame.js";

// One archived game per thread, with its own SettleGraph process: analysis
// never shares a worker with live bots and never blocks the game server.
const { archive, worker } = workerData;
const client = new SettleGraphV2Client({
  workerPath: worker.workerPath,
  modelPath: worker.modelPath,
  expectedModel: worker.expectedModel,
  workerCwd: worker.workerCwd ?? undefined,
  timeoutMs: worker.timeoutMs ?? 10_000,
  logger: { info() {}, warn() {} },
});
try {
  const health = await client.start();
  const analysis = await analyseArchivedGame({
    archive,
    analyse: (request) => client.analyse(request),
    model: { sha256: health.modelSha256, checkpoint: worker.expectedModel?.checkpoint },
  });
  parentPort.postMessage(analysis.positions.length
    ? { status: "ready", analysis }
    : { status: "unavailable", errorCode: "no-positions" });
} catch {
  // Archives hold hidden hands; keep diagnostics fixed.
  parentPort.postMessage({ status: "unavailable", errorCode: "worker-error" });
} finally {
  client.close();
}
