import { afterEach, describe, expect, it, vi } from "vitest";
import { createEffectBus } from "../EffectBus";

afterEach(() => {
  vi.useRealTimers();
});

describe("EffectBus", () => {
  it("delivers events to subscribers", () => {
    const bus = createEffectBus();
    const handler = vi.fn();
    bus.on("fx", handler);
    bus.emit({ type: "fx", payload: { ok: true } });
    expect(handler).toHaveBeenCalledWith({ type: "fx", payload: { ok: true } });
  });

  it("dedupes events by effectId within window", () => {
    const bus = createEffectBus({ dedupeWindowMs: 1000 });
    const handler = vi.fn();
    bus.on("fx", handler);
    bus.emit({ type: "fx", effectId: "same" });
    bus.emit({ type: "fx", effectId: "same" });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("delivers different event types that share an effectId", () => {
    // A dev-card play uses one effectId for its start and its resolve.
    const bus = createEffectBus({ dedupeWindowMs: 1000 });
    const start = vi.fn();
    const resolve = vi.fn();
    bus.on("devcard:play:start", start);
    bus.on("devcard:play:resolve", resolve);

    bus.emit({ type: "devcard:play:start", effectId: "devcard:monopoly:1:turn-5" });
    bus.emit({ type: "devcard:play:resolve", effectId: "devcard:monopoly:1:turn-5" });
    bus.emit({ type: "devcard:play:resolve", effectId: "devcard:monopoly:1:turn-5" });

    expect(start).toHaveBeenCalledTimes(1);
    expect(resolve).toHaveBeenCalledTimes(1);
  });

  it("drops stale effect IDs from the dedupe cache", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-13T12:00:00.000Z"));

    const bus = createEffectBus({ dedupeWindowMs: 1000 });
    bus.emit({ type: "fx", effectId: "old" });

    vi.setSystemTime(new Date("2026-06-13T12:00:01.001Z"));
    bus.emit({ type: "fx", effectId: "new" });

    expect(bus._debugRecentSize()).toBe(1);
  });
});
