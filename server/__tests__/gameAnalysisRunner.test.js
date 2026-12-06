import { describe, expect, it, vi } from "vitest";
import { createGameAnalysisRunner } from "../archive/analysis/createGameAnalysisRunner.js";

function createReplayPool(ids) {
  const rows = new Map(ids.map((id) => [id, { analysis_status: "not-recorded", analysis_json: null, analysis_error_code: null }]));
  const pool = {
    rows,
    query: vi.fn(async (sql, params) => {
      const row = rows.get(params[0]);
      if (sql.includes("SELECT initial_state_json")) {
        return { rows: row?.analysis_status === "not-recorded" ? [{ initial_state_json: { id: params[0] }, log_json: [], final_state_json: null }] : [] };
      }
      if (sql.includes("UPDATE archived_match_replays")) {
        if (row?.analysis_status === "not-recorded") {
          Object.assign(row, { analysis_json: params[1] && JSON.parse(params[1]), analysis_status: params[2], analysis_error_code: params[3] });
        }
        return { rows: [] };
      }
      throw new Error(`Unhandled query ${sql}`);
    }),
  };
  return pool;
}

describe("createGameAnalysisRunner", () => {
  it("analyses queued archives one at a time and stores each outcome", async () => {
    const pool = createReplayPool(["a", "b"]);
    let active = 0;
    const runJob = vi.fn(async (archive) => {
      active += 1;
      expect(active).toBe(1);
      await new Promise((resolve) => setTimeout(resolve, 5));
      active -= 1;
      return archive.initialState.id === "a"
        ? { status: "ready", analysis: { format: "settlehex-analysis", positions: [{ frame: 2 }] } }
        : { status: "unavailable", errorCode: "timeout" };
    });
    const runner = createGameAnalysisRunner({ pool, runJob, logger: {} });

    runner.enqueue("a");
    runner.enqueue("b");
    await runner.whenIdle();

    expect(runJob).toHaveBeenCalledTimes(2);
    expect(pool.rows.get("a")).toMatchObject({ analysis_status: "ready", analysis_json: { positions: [{ frame: 2 }] } });
    expect(pool.rows.get("b")).toMatchObject({ analysis_status: "unavailable", analysis_error_code: "timeout", analysis_json: null });
  });

  it("keeps going after a failed job and never analyses a game twice", async () => {
    const pool = createReplayPool(["a", "b"]);
    const logger = { error: vi.fn() };
    const runJob = vi.fn()
      .mockRejectedValueOnce(new Error("boom"))
      .mockResolvedValue({ status: "ready", analysis: { format: "settlehex-analysis", positions: [] } });
    const runner = createGameAnalysisRunner({ pool, runJob, logger });

    runner.enqueue("a");
    runner.enqueue("b");
    await runner.whenIdle();
    runner.enqueue("b");
    await runner.whenIdle();

    expect(logger.error).toHaveBeenCalledTimes(1);
    expect(pool.rows.get("a").analysis_status).toBe("not-recorded");
    expect(pool.rows.get("b").analysis_status).toBe("ready");
    expect(runJob).toHaveBeenCalledTimes(2);
  });

  it("drops work beyond its queue limit instead of growing without bound", async () => {
    const pool = createReplayPool(["a", "b", "c"]);
    const runJob = vi.fn(async () => ({ status: "unavailable", errorCode: "no-positions" }));
    const runner = createGameAnalysisRunner({ pool, runJob, maxPending: 1, logger: { warn: vi.fn() } });

    // One running and one waiting; a third is refused.
    expect(runner.enqueue("a")).toBe(true);
    expect(runner.enqueue("b")).toBe(true);
    expect(runner.enqueue("c")).toBe(false);
    await runner.whenIdle();
    expect(runJob).toHaveBeenCalledTimes(2);
    expect(pool.rows.get("c").analysis_status).toBe("not-recorded");
  });
});
