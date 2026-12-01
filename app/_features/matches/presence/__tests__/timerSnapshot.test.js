import { describe, expect, it } from "vitest";
import {
  getTimerRemainingMs,
  normalizeTimerSnapshot
} from "../timerSnapshot";

describe("timerSnapshot", () => {
  it("timestamps server snapshots using local receipt time", () => {
    expect(
      normalizeTimerSnapshot(
        { kind: "stage", remainingMs: 10000 },
        900,
        1000
      )
    ).toEqual({
      kind: "stage",
      remainingMs: 10000,
      receivedAtMs: 1000
    });
  });

  it.each([1000, 121000])("counts the same duration when the browser clock reads %d", (receipt) => {
    const snapshot = normalizeTimerSnapshot({ remainingMs: 10000 }, 61000, receipt);
    expect(getTimerRemainingMs(snapshot, receipt + 1000)).toBe(9000);
  });

  it("returns null when no timer snapshot is available", () => {
    expect(normalizeTimerSnapshot(null, 900, 1000)).toBe(null);
  });

  it("computes visible remaining time and clamps elapsed snapshots to zero", () => {
    const snapshot = {
      remainingMs: 2000,
      receivedAtMs: 1000
    };

    expect(getTimerRemainingMs(snapshot, 1500)).toBe(1500);
    expect(getTimerRemainingMs(snapshot, 4000)).toBe(0);
    expect(getTimerRemainingMs(null, 4000)).toBe(null);
  });
});
