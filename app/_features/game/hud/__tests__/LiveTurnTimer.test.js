import { describe, expect, it, vi } from "vitest";
import { getTimerClockOffset, normalizeServerTimerSnapshot } from "../../../matches/presence/timerSnapshot";
import {
  LIVE_TURN_TIMER_INTERVAL_MS,
  formatTimer,
  getLiveTurnTimerPresentation,
  getTimerSeconds,
  getTurnClock,
  startLiveTurnTimerTicker,
} from "../LiveTurnTimer";

const timerSnapshot = {
  kind: "turn",
  remainingMs: 6_000,
  receivedAtMs: 1_000,
  serverDelayMs: 0,
};

describe("LiveTurnTimer", () => {
  it("deducts delivery delay and catches up to the server deadline as soon as a tab returns", () => {
    const page = new EventTarget();
    vi.stubGlobal("document", page);
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    const now = vi.spyOn(performance, "now");
    try {
      const offset = getTimerClockOffset({ sentAtMs: 1000, receivedAtMs: 1100, serverTimeMs: 61000 });
      const snapshot = normalizeServerTimerSnapshot(
        { remainingMs: 5000, deadlineAtMs: 67000 }, 62000, offset
      );
      // The five-second push reached the client two seconds late.
      now.mockReturnValue(4000);
      const clock = getTurnClock(snapshot);
      const changed = vi.fn();
      const stop = clock.subscribe(changed);
      expect(clock.getSeconds()).toBe(3);
      changed.mockClear();

      // No interval callbacks while the page is frozen. Only one second
      // remains when it becomes visible. Do not replay the missed ticks.
      page.hidden = true;
      page.dispatchEvent(new Event("visibilitychange"));
      now.mockReturnValue(6000);
      page.hidden = false;
      page.dispatchEvent(new Event("visibilitychange"));
      expect(clock.getSeconds()).toBe(1);
      expect(changed).toHaveBeenCalledOnce();
      now.mockReturnValue(7000);
      vi.advanceTimersByTime(250);
      expect(clock.getSeconds()).toBe(0);
      stop();
      now.mockClear();
      page.dispatchEvent(new Event("visibilitychange"));
      expect(now).not.toHaveBeenCalled();
    } finally {
      now.mockRestore();
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });

  it.each(["local", "server"])("samples the %s clock at full precision and only signals new display seconds", (source) => {
    vi.useFakeTimers({ toFake: ["Date", "performance", "setInterval", "clearInterval"] });
    try {
      vi.setSystemTime(1000);
      const start = source === "server" ? performance.now() : Date.now();
      const snapshot = source === "server"
        ? { localDeadlineMs: start + 7650 }
        : { remainingMs: 7650, receivedAtMs: start };
      const clock = getTurnClock(snapshot);
      const changed = vi.fn();
      const stop = clock.subscribe(changed);
      changed.mockClear();
      for (let elapsed = 250; elapsed <= 8500; elapsed += 250) {
        vi.advanceTimersByTime(250);
        const remaining = Math.max(0, 7650 - elapsed);
        const current = getLiveTurnTimerPresentation({
          timerSnapshot: snapshot, nowMs: clock.getSnapshot(), enabled: true,
        });
        expect(current.timerMs).toBe(remaining);
        expect(current.timerText).toBe(formatTimer(remaining));
        expect(current.isLowTimerAlertActive).toBe(remaining < 6000);
        expect(changed).toHaveBeenCalledTimes(7 - Math.floor(remaining / 1000));
      }
      stop();
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it.each(["local", "server"])("keeps staggered readers in sync on the %s clock until the last one leaves", (source) => {
    vi.useFakeTimers({ toFake: ["Date", "performance", "setInterval", "clearInterval"] });
    try {
      vi.setSystemTime(1000);
      const snapshot = source === "server"
        ? { localDeadlineMs: performance.now() + 6100 }
        : { ...timerSnapshot, remainingMs: 6100 };
      const portrait = getTurnClock(snapshot);
      const onPortrait = vi.fn();
      const leavePortrait = portrait.subscribe(onPortrait);
      vi.advanceTimersByTime(150);
      const action = getTurnClock(snapshot);
      const onAction = vi.fn();
      const leaveAction = action.subscribe(onAction);
      const display = clock => getLiveTurnTimerPresentation({
        timerSnapshot: snapshot, nowMs: clock.getSnapshot(), enabled: true,
      });
      expect(display(action)).toEqual(display(portrait));
      expect(vi.getTimerCount()).toBe(1);
      vi.advanceTimersByTime(100);
      expect(display(action)).toMatchObject({ timerText: "0:05", isLowTimerAlertActive: true });
      expect(display(portrait)).toEqual(display(action));
      leavePortrait();
      onPortrait.mockClear();
      onAction.mockClear();
      vi.advanceTimersByTime(1000);
      expect(onPortrait).not.toHaveBeenCalled();
      expect(onAction).toHaveBeenCalled();
      expect(display(action).timerText).toBe("0:04");
      leaveAction();
      expect(vi.getTimerCount()).toBe(0);
      vi.advanceTimersByTime(1000);
      expect(display(getTurnClock(snapshot)).timerText).toBe("0:03");
    } finally {
      vi.useRealTimers();
    }
  });

  it("preserves HUD timer formatting", () => {
    expect(formatTimer(null)).toBeNull();
    expect(formatTimer(85_900)).toBe("1:25");
    expect(formatTimer(5_000)).toBe("0:05");
    expect(formatTimer(-500)).toBe("0:00");
    expect(getTimerSeconds(null)).toBe(Number.POSITIVE_INFINITY);
    expect(getTimerSeconds(5_999)).toBe(5);
    expect(getTimerSeconds(-1)).toBe(0);
  });

  it("derives visible low-time presentation", () => {
    expect(
      getLiveTurnTimerPresentation({
        timerSnapshot,
        nowMs: 1_100,
        enabled: true,
        statusType: "playing",
        statusKind: "your_turn",
      })
    ).toEqual({
      timerMs: 5_900,
      timerText: "0:05",
      showStatusTimer: true,
      isLowTimerAlertActive: true,
    });
  });

  it("preserves suppression and hidden behaviour", () => {
    expect(
      getLiveTurnTimerPresentation({
        timerSnapshot,
        nowMs: 1_100,
        enabled: true,
        statusType: "rolling",
        statusKind: "your_turn",
      }).isLowTimerAlertActive
    ).toBe(false);
    expect(
      getLiveTurnTimerPresentation({
        timerSnapshot,
        nowMs: 1_100,
        enabled: true,
        statusType: "playing",
        statusKind: "waiting_for_roll",
      }).isLowTimerAlertActive
    ).toBe(false);
    expect(
      getLiveTurnTimerPresentation({
        timerSnapshot,
        nowMs: 1_100,
        enabled: false,
        statusType: "playing",
        statusKind: "your_turn",
      })
    ).toEqual({
      timerMs: null,
      timerText: null,
      showStatusTimer: false,
      isLowTimerAlertActive: false,
    });
  });

  it("starts one 250ms ticker and cleans it up", () => {
    const onTick = vi.fn();
    const setIntervalFn = vi.fn(() => 41);
    const clearIntervalFn = vi.fn();
    const nowFn = vi.fn().mockReturnValueOnce(1_000).mockReturnValueOnce(1_250);

    const cleanup = startLiveTurnTimerTicker({
      enabled: true,
      onTick,
      nowFn,
      setIntervalFn,
      clearIntervalFn,
    });

    expect(onTick).toHaveBeenCalledWith(1_000);
    expect(setIntervalFn).toHaveBeenCalledWith(
      expect.any(Function),
      LIVE_TURN_TIMER_INTERVAL_MS
    );
    setIntervalFn.mock.calls[0][0]();
    expect(onTick).toHaveBeenLastCalledWith(1_250);
    cleanup();
    expect(clearIntervalFn).toHaveBeenCalledWith(41);
  });

  it("does not tick while disabled", () => {
    const onTick = vi.fn();
    const setIntervalFn = vi.fn();
    const clearIntervalFn = vi.fn();
    const cleanup = startLiveTurnTimerTicker({
      enabled: false,
      onTick,
      setIntervalFn,
      clearIntervalFn,
    });

    expect(onTick).not.toHaveBeenCalled();
    expect(setIntervalFn).not.toHaveBeenCalled();
    cleanup();
    expect(clearIntervalFn).not.toHaveBeenCalled();
  });
});
