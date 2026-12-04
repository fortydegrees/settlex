import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { startPostgameRatingRequest, usePostgameRatingResult } from "../_features/replay/usePostgameRatingResult.js";

describe("live postgame rating lookup", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("renders a reopened archive without a live match or an outstanding request", () => {
    function ArchivedResult() {
      const rating = usePostgameRatingResult({ enabled: false });
      return rating?.status ?? "archived";
    }
    expect(renderToStaticMarkup(createElement(ArchivedResult))).toBe("archived");
  });

  it("keeps preparing through an archive retry and stops after receiving stored changes", async () => {
    const result = { status: "rated", changes: [{ seatId: "0", change: 107, rating: "1607?" }] };
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 202 }))
      .mockRejectedValueOnce(new Error("Connection interrupted"))
      .mockResolvedValueOnce(Response.json(result));
    const onResult = vi.fn();
    const cancel = startPostgameRatingRequest({ matchID: "x", onResult, fetchImpl });
    try {
      await vi.advanceTimersByTimeAsync(750);
      expect(onResult).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1_500);
      expect(onResult).toHaveBeenCalledWith(result);
      await vi.advanceTimersByTimeAsync(10_000);
      expect(fetchImpl).toHaveBeenCalledTimes(3);
    } finally {
      cancel();
    }
  });

  it("discards a delayed result after leaving the match", async () => {
    const onResult = vi.fn();
    let respond;
    const fetchImpl = vi.fn(() => new Promise((resolve) => { respond = resolve; }));
    const cancel = startPostgameRatingRequest({ matchID: "old", onResult, fetchImpl });
    cancel();
    respond(Response.json({ status: "unrated" }));
    await vi.runAllTimersAsync();
    expect(onResult).not.toHaveBeenCalled();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});
