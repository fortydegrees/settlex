import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { revealBoard } from "../revealBoard";

describe("opening on the live board", () => {
  let board, screen, motion;
  beforeEach(() => {
    vi.useFakeTimers();
    motion = new EventTarget();
    vi.stubGlobal("document", new EventTarget());
    vi.stubGlobal("window", Object.assign(new EventTarget(), { matchMedia: () => motion }));
    screen = { setAttribute: vi.fn(), removeAttribute: vi.fn() };
    board = { closest: () => screen };
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("settles once and removes all interrupt handlers", () => {
    revealBoard(board);
    expect(screen.setAttribute).toHaveBeenCalledWith("data-board-reveal", "");
    vi.runAllTimers();
    window.dispatchEvent(new Event("pointerdown"));
    motion.dispatchEvent(new Event("change"));
    expect(screen.removeAttribute).toHaveBeenCalledTimes(1);
  });

  it("does not swallow the first placement or leave a timer behind", () => {
    const place = vi.fn();
    revealBoard(board);
    window.addEventListener("pointerdown", place);
    window.dispatchEvent(new Event("pointerdown", { cancelable: true }));
    expect(place).toHaveBeenCalledOnce();
    expect(screen.removeAttribute).toHaveBeenCalledWith("data-board-reveal");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("skips or interrupts the wave on reduced motion and hidden tabs", () => {
    document.hidden = true;
    revealBoard(board);
    document.hidden = false;
    motion.matches = true;
    revealBoard(board);
    expect(screen.setAttribute).not.toHaveBeenCalled();
    motion.matches = false;
    revealBoard(board);
    motion.dispatchEvent(new Event("change"));
    expect(screen.removeAttribute).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });
});
