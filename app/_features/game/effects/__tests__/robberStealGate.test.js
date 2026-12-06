import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  LANDING_WAIT_LIMIT_MS,
  STEAL_AFTER_LANDING_MS,
  createRobberStealGate
} from "../robberStealGate";

describe("robber steal gate", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("plays the steal straight away when no robber hop is in flight", () => {
    const gate = createRobberStealGate();
    const steal = vi.fn();
    gate.afterLanding(steal);
    expect(steal).toHaveBeenCalledTimes(1);
  });

  it("holds the steal until the robber lands, then plays it just after", () => {
    const gate = createRobberStealGate();
    const steal = vi.fn();
    gate.arm();
    gate.afterLanding(steal);

    vi.advanceTimersByTime(900);
    expect(steal).not.toHaveBeenCalled();

    gate.land();
    vi.advanceTimersByTime(STEAL_AFTER_LANDING_MS - 1);
    expect(steal).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(steal).toHaveBeenCalledTimes(1);
  });

  it("plays the steal immediately for the mover, whose hop is skipped", () => {
    const gate = createRobberStealGate();
    const steal = vi.fn();
    gate.arm();
    gate.land();
    gate.afterLanding(steal);
    expect(steal).toHaveBeenCalledTimes(1);
  });

  it("still plays the steal if the landing never reports", () => {
    const gate = createRobberStealGate();
    const steal = vi.fn();
    gate.arm();
    gate.afterLanding(steal);
    vi.advanceTimersByTime(LANDING_WAIT_LIMIT_MS + STEAL_AFTER_LANDING_MS);
    expect(steal).toHaveBeenCalledTimes(1);
  });

  it("plays each held steal once, even if the landing reports twice", () => {
    const gate = createRobberStealGate();
    const steal = vi.fn();
    gate.arm();
    gate.afterLanding(steal);
    gate.land();
    gate.land();
    vi.advanceTimersByTime(LANDING_WAIT_LIMIT_MS * 2);
    expect(steal).toHaveBeenCalledTimes(1);
  });
});
