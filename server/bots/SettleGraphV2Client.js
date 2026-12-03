import { spawn } from "node:child_process";
import { createInterface } from "node:readline";

export const SETTLEGRAPH_V2_MODEL_SHA256 =
  "072906d17077f1ed3fa4e9254999a8920ec243bdda3ab42575258492b58465c8";
export const SETTLEGRAPH_005_MODEL_SHA256 =
  "382a8708312d469efdbb7333891a3469bd204d46d85ec02e218e0c0b377437ca";
export const SETTLEGRAPH_006_MODEL_SHA256 =
  "299c23241e1ca32c4b9203206a9b2c17fc7f6246d4adff0f6d3a9ad6404b736b";
export const SETTLEGRAPH_007_MODEL_SHA256 =
  "88ef6db4c7cf1958774e8e0bcbda0eeb49ac683f50b960bd2cdb67a381e2df79";
export const SETTLEGRAPH_008_MODEL_SHA256 =
  "d3896b710bd8d90ad98838ca89aa298800039c73efaff0fbb5a2435ac21f7e35";
export const SETTLEGRAPH_009_MODEL_SHA256 =
  "d87d121a332766667fb65481593472ba937c35386c2cc3478a654127115ecccf";
export const SETTLEGRAPH_V2_CONTRACT_SHA256 =
  "a64b9d0daaa3bb6f60f0c0c42bfc52b53ba4a4672263b85d899805323bc97e55";

const EXPECTED_CONTRACT = Object.freeze({
  model_kind: "SettleGraph/CTNN-v2",
  observation_version: 2,
  observation_dim: 1445,
  codec_version: 1,
  action_count: 299,
  contract_sha256: SETTLEGRAPH_V2_CONTRACT_SHA256
});

const INCUMBENT_V3_CONTRACT = Object.freeze({
  ...EXPECTED_CONTRACT,
  model_kind: "SettleGraph/CTNN-v3",
  observation_version: 3,
  observation_dim: 1464
});

export class SettleGraphV2Client {
  constructor({
    workerPath,
    modelPath,
    expectedModel = null,
    workerCwd,
    timeoutMs = 3000,
    spawnImpl = spawn,
    logger = console
  }) {
    this.workerPath = workerPath;
    this.modelPath = modelPath;
    this.expectedModel = expectedModel;
    this.workerCwd = workerCwd;
    this.timeoutMs = Math.max(1, Number(timeoutMs) || 3000);
    this.spawnImpl = spawnImpl;
    this.logger = logger;

    this.proc = null;
    this.stdoutReader = null;
    this.pending = new Map();
    this.nextRequestId = 1;
    this.readyPromise = null;
    this.modelSha256 = expectedModel?.sha256 ?? null;
  }

  start() {
    if (this.readyPromise) return this.readyPromise;
    this.readyPromise = this.startAndPreflight().catch((error) => {
      this.terminateWorker(error);
      throw error;
    });
    return this.readyPromise;
  }

  async startAndPreflight() {
    if (!this.workerPath) {
      throw new Error("workerPath is required to start SettleGraph V2.");
    }
    if (!this.modelPath) {
      throw new Error("modelPath is required to start SettleGraph V2.");
    }

    const workerArgs = ["--model", this.modelPath];
    if (this.expectedModel) workerArgs.push("--expected-model-sha256", this.expectedModel.sha256);
    const proc = this.spawnImpl(
      this.workerPath,
      workerArgs,
      {
        cwd: this.workerCwd,
        stdio: ["pipe", "pipe", "pipe"],
        env: { ...process.env }
      }
    );
    this.proc = proc;
    this.stdoutReader = createInterface({ input: proc.stdout });
    this.stdoutReader.on("line", (line) => this.handleStdoutLine(line));
    proc.stderr.on("data", (chunk) => {
      const text = chunk?.toString?.().trimEnd();
      if (text) this.logger.info?.(`[settlegraph-v2] ${text}`);
    });
    proc.on("error", (error) => this.handleWorkerFailure(proc, error));
    proc.stdin.on("error", (error) => this.handleWorkerFailure(proc, error));
    proc.on("exit", (code, signal) => {
      this.handleWorkerFailure(
        proc,
        new Error(
          `SettleGraph V2 worker exited (code=${code}, signal=${signal ?? "none"}).`
        )
      );
    });

    const health = await this.sendRequest({ mode: "health" });
    this.validateHealth(health);
    return health;
  }

  validateHealth(health) {
    const expectedContract = this.expectedModel
      ? (this.expectedModel.observationVersion === 3 ? INCUMBENT_V3_CONTRACT : EXPECTED_CONTRACT)
      : health?.modelSha256 === SETTLEGRAPH_V2_MODEL_SHA256
      ? EXPECTED_CONTRACT
      : [SETTLEGRAPH_005_MODEL_SHA256, SETTLEGRAPH_006_MODEL_SHA256, SETTLEGRAPH_007_MODEL_SHA256, SETTLEGRAPH_008_MODEL_SHA256, SETTLEGRAPH_009_MODEL_SHA256].includes(health?.modelSha256)
        ? INCUMBENT_V3_CONTRACT
        : null;
    if (!expectedContract || (this.modelSha256 && health.modelSha256 !== this.modelSha256)) {
      throw new Error(
        `SettleGraph V2 model SHA-256 mismatch: expected ${this.modelSha256 ?? "approved V2, 005, 006, 007, 008 or 009"}, received ${health?.modelSha256 ?? "missing"}.`
      );
    }
    for (const [key, expected] of Object.entries(expectedContract)) {
      if (health?.contract?.[key] !== expected) {
        throw new Error(
          `SettleGraph V2 contract mismatch for ${key}: expected ${expected}, received ${health?.contract?.[key] ?? "missing"}.`
        );
      }
    }
    this.modelSha256 = health.modelSha256;
    // Workers built before the analysis board report no modes; they decide only.
    this.modes = Array.isArray(health.modes) ? health.modes.map(String) : ["health", "decide"];
  }

  /**
   * SettleGraph's view of a position, for the analysis board: the side to
   * move's value and every legal action with the policy's probability, most
   * likely first. The first action is always the one `decide` would play.
   * Not for live games: callers must gate it to finished matches.
   */
  async analyse({ playerId, state }) {
    await this.start();
    if (!this.modes?.includes("analyse")) {
      throw new Error("This SettleGraph V2 worker cannot analyse positions; rebuild it.");
    }
    const response = await this.sendRequest({
      mode: "analyse",
      playerId: String(playerId),
      state
    });
    if (response?.modelSha256 !== this.modelSha256) {
      throw new Error("SettleGraph V2 analysis returned an unexpected model identity.");
    }
    if (response?.stateId !== state?._stateID) {
      throw new Error(
        `SettleGraph V2 analysed stale state ${response?.stateId}; expected ${state?._stateID}.`
      );
    }
    const actions = response?.actions;
    const valid = Array.isArray(actions) && actions.length > 0 && actions.every((action) =>
      Number.isInteger(action?.actionId)
      && Number.isFinite(action?.probability)
      && action.probability >= 0
      && action.probability <= 1
      && (action.plannedMoves === null || Array.isArray(action.plannedMoves)));
    if (!valid || !Number.isFinite(response?.value)) {
      throw new Error("SettleGraph V2 returned a malformed analysis.");
    }
    return {
      value: response.value,
      legalActionCount: response.legalActionCount,
      actions,
      modelSha256: response.modelSha256
    };
  }

  async decide({ playerId, state }) {
    await this.start();
    const response = await this.sendRequest({
      mode: "decide",
      playerId: String(playerId),
      state
    });
    if (response?.modelSha256 !== this.modelSha256) {
      throw new Error("SettleGraph V2 decision returned an unexpected model identity.");
    }
    if (response?.stateId !== state?._stateID) {
      throw new Error(
        `SettleGraph V2 returned stale state ${response?.stateId}; expected ${state?._stateID}.`
      );
    }
    if (!Array.isArray(response?.plannedMoves) || response.plannedMoves.length === 0) {
      throw new Error("SettleGraph V2 returned no planned moves.");
    }
    return response;
  }

  sendRequest(payload) {
    const proc = this.proc;
    if (!proc?.stdin?.writable) {
      return Promise.reject(new Error("SettleGraph V2 worker is not writable."));
    }

    const requestId = String(this.nextRequestId++);
    const request = { id: requestId, ...payload };
    return new Promise((resolve, reject) => {
      const timeoutId = setTimeout(() => {
        this.pending.delete(requestId);
        const error = new Error(
          `SettleGraph V2 ${payload.mode} request timed out after ${this.timeoutMs}ms.`
        );
        reject(error);
        this.terminateWorker(error);
      }, this.timeoutMs);
      this.pending.set(requestId, { resolve, reject, timeoutId });
      proc.stdin.write(`${JSON.stringify(request)}\n`, (error) => {
        if (!error) return;
        clearTimeout(timeoutId);
        this.pending.delete(requestId);
        reject(error);
        this.terminateWorker(error);
      });
    });
  }

  handleStdoutLine(line) {
    let message;
    try {
      message = JSON.parse(line);
    } catch {
      this.logger.warn?.(`[settlegraph-v2] invalid JSON response: ${line}`);
      return;
    }
    const requestId = message?.id == null ? null : String(message.id);
    const entry = requestId == null ? null : this.pending.get(requestId);
    if (!entry) return;
    clearTimeout(entry.timeoutId);
    this.pending.delete(requestId);
    if (message.ok !== true || message.error) {
      entry.reject(new Error(String(message.error ?? "SettleGraph V2 worker request failed.")));
      return;
    }
    entry.resolve(message);
  }

  handleWorkerFailure(proc, error) {
    if (this.proc !== proc) return;
    this.terminateWorker(error, { kill: false });
  }

  terminateWorker(error, { kill = true } = {}) {
    const proc = this.proc;
    this.proc = null;
    this.readyPromise = null;
    this.stdoutReader?.close();
    this.stdoutReader = null;
    for (const entry of this.pending.values()) {
      clearTimeout(entry.timeoutId);
      entry.reject(error);
    }
    this.pending.clear();
    if (kill && proc) proc.kill();
  }

  close() {
    this.terminateWorker(new Error("SettleGraph V2 worker closed."));
  }
}
