import { describe, expect, it } from "vitest";
import {
  getTimerClockOffset,
  getTimerRemainingMs,
  normalizeLocalTimerSnapshot,
  normalizeServerTimerSnapshot,
  selectPresentedTimer
} from "../timerSnapshot";

describe("timerSnapshot", () => {
  it("timestamps sandbox snapshots using local receipt time", () => {
    expect(
      normalizeLocalTimerSnapshot(
        { kind: "stage", remainingMs: 10000 },
        1000
      )
    ).toEqual({
      kind: "stage",
      remainingMs: 10000,
      receivedAtMs: 1000
    });
  });

  it.each([1000, 121000])("counts the same duration when the browser clock reads %d", (receipt) => {
    const snapshot = normalizeLocalTimerSnapshot({ remainingMs: 10000 }, receipt);
    expect(getTimerRemainingMs(snapshot, receipt + 1000)).toBe(9000);
  });

  it.each(["main:postRoll", "main:moveRobber"])(
    "shows zero at expiry after a three-second presentation delay in %s",
    (stageKey) => {
      const snapshot = normalizeServerTimerSnapshot(
        { stageKey, remainingMs: 5_000, deadlineAtMs: 65_000 },
        60_000,
        getTimerClockOffset({ sentAtMs: 500, receivedAtMs: 600, serverTimeMs: 59_500 })
      );

      expect(getTimerRemainingMs(snapshot, 4_000)).toBe(2_000);
      expect(getTimerRemainingMs(snapshot, 6_000)).toBe(0);
    }
  );

  it("bounds the deadline using the earliest possible instant of the server sample", () => {
    // The server sampled 180ms into this 200ms round trip. With this
    // asymmetric path, the rendered timer still reaches zero before expiry.
    const clockOffsetMs = getTimerClockOffset({
      sentAtMs: 1_000, receivedAtMs: 1_200, serverTimeMs: 121_180
    });
    const snapshot = normalizeServerTimerSnapshot({ remainingMs: 5_000 }, 122_000, clockOffsetMs);

    expect(getTimerRemainingMs(snapshot, 5_000)).toBe(1_820);
    expect(getTimerRemainingMs(snapshot, 7_000)).toBe(0);
  });

  it("keeps an unsynchronized HUD from showing a misleading countdown", () => {
    const offset = getTimerClockOffset({ sentAtMs: 1_000, receivedAtMs: 4_000, serverTimeMs: 1_100 });
    expect(offset).toBeNull();
    expect(normalizeServerTimerSnapshot({ remainingMs: 5_000 }, 1_100, offset)).toBeNull();
  });

  it("uses a bonus deadline for the same stage without waiting for animations", () => {
    const extended = { stageKey: "main:postRoll", turnNumber: 2, localDeadlineMs: 25_000 };
    expect(selectPresentedTimer(extended, 2, "main:postRoll")).toBe(extended);
    expect(getTimerRemainingMs(extended, 12_000)).toBe(13_000);
    expect(selectPresentedTimer(extended, 1, "main:postRoll")).toBeNull();
    expect(selectPresentedTimer(extended, 2, "main:moveRobber")).toBeNull();
  });

  it("returns null when no timer snapshot is available", () => {
    expect(normalizeLocalTimerSnapshot(null, 1000)).toBeNull();
    expect(normalizeServerTimerSnapshot(null, 900, 100)).toBeNull();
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
