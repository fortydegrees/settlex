import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AUTO_SCROLL_IDLE_MS,
  createFeedPanelScrollState,
  forceFeedPanelAutoScroll,
  handleFeedPanelBlur,
  handleFeedPanelFocus,
  handleFeedPanelMouseEnter,
  handleFeedPanelMouseLeave,
  handleFeedPanelResize,
  handleFeedPanelScroll,
  interruptFeedPanelAutoScroll,
  runFeedPanelAutoScrollIfNeeded,
  scrollFeedPanelRowIntoView,
} from "../FeedPanelScrollState";

afterEach(() => {
  vi.useRealTimers();
});

describe("FeedPanelScrollState", () => {
  it("tracks repeated steps and distant replay jumps without queuing long scrolls", () => {
    const viewport = { getBoundingClientRect: () => ({ top: 10, bottom: 210, height: 200 }) };
    const scrollIntoView = vi.fn();
    const seek = (top, rapid) => scrollFeedPanelRowIntoView({
      getBoundingClientRect: () => ({ top, bottom: top + 32 }), scrollIntoView,
    }, viewport, rapid);
    seek(215, false);
    expect(scrollIntoView).toHaveBeenLastCalledWith({ block: "nearest", behavior: "auto" });
    seek(245, true);
    expect(scrollIntoView).toHaveBeenLastCalledWith({ block: "nearest", behavior: "instant" });
    for (const top of [-450, 580]) {
      seek(top, false);
      expect(scrollIntoView).toHaveBeenLastCalledWith({ block: "center", behavior: "instant" });
    }
  });

  it("follows a shrinking viewport across interleaved scroll events without pulling a reader forward", () => {
    const state = createFeedPanelScrollState();
    const el = { scrollHeight: 1200, clientHeight: 300, clientWidth: 260, scrollTop: 900,
      scrollTo({ top }) { this.scrollTop = Math.min(top, this.scrollHeight - this.clientHeight); } };
    handleFeedPanelResize(state, el);
    for (const height of [290, 275, 250, 225, 200]) {
      el.clientHeight = height;
      expect(handleFeedPanelScroll(state, el)).toBe(false);
      handleFeedPanelResize(state, el);
      expect(el.scrollTop).toBe(1200 - height);
      expect(handleFeedPanelScroll(state, el)).toBe(true);
    }
    el.scrollTop = 470;
    handleFeedPanelScroll(state, el);
    el.clientHeight = 285;
    handleFeedPanelResize(state, el);
    expect(el.scrollTop).toBe(470);
  });

  it("resumes automatic scrolling after the pointer leaves and becomes idle", () => {
    vi.useFakeTimers();
    const state = createFeedPanelScrollState();
    const onIdleResume = vi.fn();

    interruptFeedPanelAutoScroll(state);
    handleFeedPanelScroll(state, { scrollHeight: 1000, clientHeight: 200, scrollTop: 400 });
    handleFeedPanelMouseEnter(state);
    handleFeedPanelMouseLeave(state, {
      idleMs: AUTO_SCROLL_IDLE_MS,
      onIdleResume
    });

    expect(state.isHoveringRef.current).toBe(false);
    expect(state.shouldAutoScrollRef.current).toBe(false);
    expect(onIdleResume).not.toHaveBeenCalled();

    vi.advanceTimersByTime(AUTO_SCROLL_IDLE_MS - 1);
    expect(state.shouldAutoScrollRef.current).toBe(false);

    vi.advanceTimersByTime(1);
    expect(state.shouldAutoScrollRef.current).toBe(true);
    expect(onIdleResume).toHaveBeenCalledOnce();
  });

  it("resumes at the bottom even while hovered and focused, and pauses away from it", () => {
    const state = createFeedPanelScrollState();
    const el = { scrollHeight: 1000, clientHeight: 200, scrollTop: 400 };
    handleFeedPanelMouseEnter(state);
    handleFeedPanelFocus(state);
    handleFeedPanelScroll(state, el);
    expect(runFeedPanelAutoScrollIfNeeded(state, el)).toBe(false);
    el.scrollTop = 799.5;
    handleFeedPanelScroll(state, el);
    el.scrollHeight += 100;
    expect(runFeedPanelAutoScrollIfNeeded(state, el, { behavior: 'auto' })).toBe(true);
    expect(el.scrollTop).toBe(900);
  });
  it("ignores intermediate automatic scroll events but lets user input interrupt", () => {
    const state = createFeedPanelScrollState();
    const el = { scrollHeight: 1000, clientHeight: 200, scrollTop: 400, scrollTo: vi.fn() };
    runFeedPanelAutoScrollIfNeeded(state, el, { requestAnimationFrameFn: fn => fn() });
    handleFeedPanelScroll(state, el);
    expect(state.shouldAutoScrollRef.current).toBe(true);
    interruptFeedPanelAutoScroll(state);
    handleFeedPanelScroll(state, el);
    expect(state.shouldAutoScrollRef.current).toBe(false);
    el.scrollTop = 800;
    handleFeedPanelScroll(state, el);
    interruptFeedPanelAutoScroll(state); // overscroll at the bottom need not emit a scroll event
    expect(state.shouldAutoScrollRef.current).toBe(true);
  });

  it("jumps directly to the maximum offset for an instant resume", () => {
    const state = createFeedPanelScrollState();
    const scrollEl = {
      scrollHeight: 320,
      clientHeight: 80,
      scrollTop: 0,
      scrollTo: vi.fn()
    };

    expect(
      runFeedPanelAutoScrollIfNeeded(state, scrollEl, {
        requestAnimationFrameFn: (callback) => callback(),
        behavior: "auto"
      })
    ).toBe(true);
    expect(scrollEl.scrollTo).not.toHaveBeenCalled();
    expect(scrollEl.scrollTop).toBe(240);
  });

  it("can force automatic scrolling while chat interaction is active", () => {
    const state = createFeedPanelScrollState();
    const scrollEl = {
      scrollHeight: 256,
      scrollTop: 0,
      scrollTo: vi.fn(function scrollTo(options) {
        this.scrollTop = options.top;
      })
    };

    state.shouldAutoScrollRef.current = false;
    state.isHoveringRef.current = true;
    state.isFocusedRef.current = true;

    expect(
      forceFeedPanelAutoScroll(state, scrollEl, {
        requestAnimationFrameFn: (callback) => callback()
      })
    ).toBe(true);
    expect(state.shouldAutoScrollRef.current).toBe(true);
    expect(scrollEl.scrollTo).toHaveBeenCalledWith({
      top: 256,
      behavior: "smooth"
    });
  });

  it("resumes automatic scrolling after focus leaves and becomes idle", () => {
    vi.useFakeTimers();
    const state = createFeedPanelScrollState();
    const onIdleResume = vi.fn();

    interruptFeedPanelAutoScroll(state);
    handleFeedPanelScroll(state, { scrollHeight: 1000, clientHeight: 200, scrollTop: 400 });
    handleFeedPanelFocus(state);
    handleFeedPanelBlur(state, {
      setTimeoutFn: setTimeout,
      clearTimeoutFn: clearTimeout,
      idleMs: 12000,
      onIdleResume
    });

    expect(state.isFocusedRef.current).toBe(false);
    expect(state.shouldAutoScrollRef.current).toBe(false);

    vi.advanceTimersByTime(11999);
    expect(state.shouldAutoScrollRef.current).toBe(false);
    expect(onIdleResume).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(state.shouldAutoScrollRef.current).toBe(true);
    expect(onIdleResume).toHaveBeenCalledOnce();
  });
});

it("never follows the tail for a replay/history feed, including idle and forced resume", () => {
  vi.useFakeTimers();
  const state = createFeedPanelScrollState({ followTail: false });
  const scrollEl = { scrollTop: 48, scrollHeight: 900, clientHeight: 200, scrollTo: vi.fn() };
  const resume = vi.fn(() => forceFeedPanelAutoScroll(state, scrollEl));
  expect(runFeedPanelAutoScrollIfNeeded(state, scrollEl)).toBe(false);
  expect(forceFeedPanelAutoScroll(state, scrollEl)).toBe(false);
  handleFeedPanelMouseLeave(state, { onIdleResume: resume });
  handleFeedPanelBlur(state, { onIdleResume: resume });
  vi.runAllTimers();
  expect(resume).not.toHaveBeenCalled();
  expect(scrollEl.scrollTo).not.toHaveBeenCalled();
  expect(scrollEl.scrollTop).toBe(48);
});

it("keeps a game log reader in place after leaving the panel when idle resume is disabled", () => {
  vi.useFakeTimers();
  const state = createFeedPanelScrollState();
  const el = { scrollHeight: 1000, clientHeight: 200, scrollTop: 400 };
  handleFeedPanelMouseEnter(state);
  handleFeedPanelFocus(state);
  handleFeedPanelScroll(state, el);
  handleFeedPanelMouseLeave(state, null);
  handleFeedPanelBlur(state, null);
  vi.runAllTimers();
  expect(runFeedPanelAutoScrollIfNeeded(state, el)).toBe(false);
  expect(el.scrollTop).toBe(400);
});

describe("return to the latest game event", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("glides briefly, ignores intermediate scrolls and resumes live following", () => {
    const state = createFeedPanelScrollState();
    const el = { scrollHeight: 1200, clientHeight: 200, scrollTop: 0,
      scrollTo({ top }) { this.scrollTop = top; handleFeedPanelScroll(state, this); } };
    const frames = [];
    vi.spyOn(performance, "now").mockReturnValue(100);
    interruptFeedPanelAutoScroll(state);
    handleFeedPanelScroll(state, el);
    forceFeedPanelAutoScroll(state, el, {
      behavior: "quick", requestAnimationFrameFn: (frame) => frames.push(frame),
    });
    frames.shift()(175);
    expect(el.scrollTop).toBeGreaterThan(0);
    expect(el.scrollTop).toBeLessThan(1000);
    expect(state.shouldAutoScrollRef.current).toBe(true);
    frames.shift()(275);
    expect(el.scrollTop).toBe(1000);
    expect(frames).toHaveLength(0);
    expect(state.isAutoScrollingRef.current).toBe(false);
  });

  it("interrupts a pending return on user input, and skips motion for reduced motion", () => {
    const state = createFeedPanelScrollState();
    const el = { scrollHeight: 900, clientHeight: 200, scrollTop: 20, scrollTo: vi.fn() };
    const cancel = vi.fn();
    vi.stubGlobal("cancelAnimationFrame", cancel);
    const options = { behavior: "quick", requestAnimationFrameFn: () => 17 };
    forceFeedPanelAutoScroll(state, el, options);
    interruptFeedPanelAutoScroll(state);
    handleFeedPanelScroll(state, el);
    expect(cancel).toHaveBeenCalledWith(17);
    expect(state.shouldAutoScrollRef.current).toBe(false);
    forceFeedPanelAutoScroll(state, el, { ...options, prefersReducedMotion: true });
    expect(el.scrollTop).toBe(700);
    expect(el.scrollTo).not.toHaveBeenCalled();
  });
});
