import path from "node:path";
import { fileURLToPath } from "node:url";
import { Worker } from "node:worker_threads";
import environment from "../../../lib/config/environment.cjs";
import { getBotModelSelection } from "../../../lib/server/bots/modelSelection.js";
import { fileWorkerExecArgv } from "../notation/convertNotation.js";

const { readEnvironment } = environment;

const unavailable = (errorCode) => ({ status: "unavailable", errorCode });

/** Runs one archive through the analysis worker thread. */
export const runAnalysisInWorkerThread = ({ archive, worker, WorkerClass = Worker, timeoutMs = 120_000 }) =>
  new Promise((resolve) => {
    let thread;
    let timer;
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      thread?.removeAllListeners("message");
      thread?.removeAllListeners("exit");
      Promise.resolve(thread?.terminate()).catch(() => {}).finally(() => resolve(value));
    };
    try {
      thread = new WorkerClass(new URL("./worker.js", import.meta.url), {
        workerData: { archive, worker }, stdout: true, stderr: true, execArgv: fileWorkerExecArgv(),
      });
      thread.stdout?.resume();
      thread.stderr?.resume();
      thread.on("error", () => {});
      thread.once("message", (message) => finish(message?.status === "ready" ? message : unavailable(message?.errorCode ?? "worker-error")));
      thread.once("error", () => finish(unavailable("worker-error")));
      thread.once("exit", () => finish(unavailable("worker-exit")));
      timer = setTimeout(() => finish(unavailable("timeout")), timeoutMs);
      timer.unref?.();
    } catch {
      finish(unavailable("worker-start"));
    }
  });

/**
 * A background queue that analyses archived matches one at a time, after
 * they are safely archived, and stores the result beside the replay. Analysis
 * is best-effort: a failure leaves the replay exactly as it was.
 */
export const createGameAnalysisRunner = ({
  pool,
  worker,
  runJob = (archive) => runAnalysisInWorkerThread({ archive, worker }),
  maxPending = 32,
  logger = console,
}) => {
  const pending = [];
  let running = false;
  let idle = Promise.resolve();
  let resolveIdle = () => {};

  const readArchive = async (archivedMatchId) => {
    const { rows } = await pool.query(
      `SELECT initial_state_json, log_json, final_state_json
         FROM archived_match_replays
        WHERE archived_match_id = $1 AND analysis_status = 'not-recorded'`,
      [archivedMatchId]
    );
    const row = rows[0];
    return row ? { initialState: row.initial_state_json, log: row.log_json ?? [], finalState: row.final_state_json } : null;
  };

  const store = (archivedMatchId, outcome) => pool.query(
    `UPDATE archived_match_replays
        SET analysis_json = $2, analysis_status = $3, analysis_error_code = $4
      WHERE archived_match_id = $1 AND analysis_status = 'not-recorded'`,
    [
      archivedMatchId,
      outcome.status === "ready" ? JSON.stringify(outcome.analysis) : null,
      outcome.status,
      outcome.status === "ready" ? null : outcome.errorCode,
    ]
  );

  const runNext = async () => {
    if (running) return;
    const archivedMatchId = pending.shift();
    if (!archivedMatchId) {
      resolveIdle();
      return;
    }
    running = true;
    try {
      const archive = await readArchive(archivedMatchId);
      if (archive) await store(archivedMatchId, await runJob(archive));
    } catch (error) {
      logger.error?.("[analysis] failed to analyse archived match", { archivedMatchId, error: error?.message });
    } finally {
      running = false;
      void runNext();
    }
  };

  return {
    enqueue(archivedMatchId) {
      if (!archivedMatchId || pending.includes(archivedMatchId)) return false;
      if (pending.length >= maxPending) {
        logger.warn?.("[analysis] queue full; skipping archived match", { archivedMatchId });
        return false;
      }
      if (!running && pending.length === 0) idle = new Promise((resolve) => { resolveIdle = resolve; });
      pending.push(archivedMatchId);
      void runNext();
      return true;
    },
    /** Resolves when the queue is empty. For tests and shutdown. */
    whenIdle: () => idle,
  };
};

/**
 * The game server's runner, or null when post-game analysis is off
 * (SETTLEHEX_POSTGAME_ANALYSIS_ENABLED, default off). Uses the same worker
 * binary and selected model as the SettleGraph bot, in a separate process.
 */
export function createGameAnalysisRunnerFromEnv({ getPool, env = process.env, logger = console } = {}) {
  if (readEnvironment(env, "SETTLEHEX_POSTGAME_ANALYSIS_ENABLED") !== "1") return null;
  const fileDir = path.dirname(fileURLToPath(import.meta.url));
  const selection = getBotModelSelection();
  const worker = {
    workerPath: readEnvironment(env, "SETTLEHEX_SETTLEGRAPH_V2_WORKER") ??
      path.resolve(fileDir, "../../../native/settlegraph/target/release/settlegraph-v2-worker"),
    workerCwd: readEnvironment(env, "SETTLEHEX_SETTLEGRAPH_V2_WORKER_CWD") ?? null,
    modelPath: selection.modelPath,
    expectedModel: { ...selection },
    timeoutMs: 10_000,
  };
  // The pool is created lazily by the server; look it up per query.
  const pool = { query: (...args) => getPool().query(...args) };
  return createGameAnalysisRunner({ pool, worker, logger });
}
