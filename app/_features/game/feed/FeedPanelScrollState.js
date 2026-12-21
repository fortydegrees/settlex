export const AUTO_SCROLL_IDLE_MS = 3000;

const createRef = (value) => ({ current: value });

export const createFeedPanelScrollState = ({ followTail = true } = {}) => ({
  followTailRef: createRef(followTail),
  shouldAutoScrollRef: createRef(true),
  idleTimeoutRef: createRef(null),
  isAutoScrollingRef: createRef(false),
  returnFrame: null,
  isHoveringRef: createRef(false),
  isFocusedRef: createRef(false),
});

const clearFeedPanelIdleTimeout = (state, clearTimeoutFn = clearTimeout) => {
  if (!state.idleTimeoutRef.current) return;
  clearTimeoutFn(state.idleTimeoutRef.current);
  state.idleTimeoutRef.current = null;
};

// Wheel/touch/key/scrollbar intent interrupts an animation; only the resulting
// scroll position decides whether to follow. Overscrolling at the bottom stays on.
export const interruptFeedPanelAutoScroll = (state, clearTimeoutFn = clearTimeout) => {
  if (state.returnFrame != null) {
    cancelAnimationFrame(state.returnFrame);
    state.returnFrame = null;
  }
  state.isAutoScrollingRef.current = false;
  clearFeedPanelIdleTimeout(state, clearTimeoutFn);
};

const isAtBottom = (el) => el.scrollHeight - el.clientHeight - el.scrollTop <= 2;

export const handleFeedPanelScroll = (state, el) => {
  if (!el) return false;
  // A scroll queued by the previous resize can fire against the next
  // frame's geometry, before ResizeObserver has pinned the new bottom.
  // Skip the transient edge fade as well. The observer updates both.
  const size = state.viewportSize;
  if (size && (size.width !== el.clientWidth || size.height !== el.clientHeight)) return false;
  if (!state.followTailRef.current) return true;
  if (isAtBottom(el)) {
    state.shouldAutoScrollRef.current = true;
    state.isAutoScrollingRef.current = false;
    clearFeedPanelIdleTimeout(state);
  } else if (!state.isAutoScrollingRef.current) {
    state.shouldAutoScrollRef.current = false;
  }
  return true;
};

export const handleFeedPanelResize = (state, el) => {
  state.viewportSize = { width: el.clientWidth, height: el.clientHeight };
  if (!state.followTailRef.current) return;
  if (state.shouldAutoScrollRef.current && !isAtBottom(el)) {
    // This is layout compensation, independent of the arrival animation.
    if (state.returnFrame != null) interruptFeedPanelAutoScroll(state);
    el.scrollTo({ top: el.scrollHeight, behavior: "instant" });
  }
  handleFeedPanelScroll(state, el);
};

export const scheduleFeedPanelAutoScrollResume = (
  state,
  {
    setTimeoutFn = setTimeout,
    clearTimeoutFn = clearTimeout,
    idleMs = AUTO_SCROLL_IDLE_MS,
    onIdleResume,
  } = {}
) => {
  clearFeedPanelIdleTimeout(state, clearTimeoutFn);
  if (!state.followTailRef.current) return;
  state.idleTimeoutRef.current = setTimeoutFn(() => {
    if (!state.followTailRef.current) return;
    state.shouldAutoScrollRef.current = true;
    onIdleResume?.();
  }, idleMs);
};

export const handleFeedPanelMouseEnter = (state, clearTimeoutFn = clearTimeout) => {
  state.isHoveringRef.current = true;
  clearFeedPanelIdleTimeout(state, clearTimeoutFn);
};

export const handleFeedPanelMouseLeave = (
  state,
  timers = {}
) => {
  state.isHoveringRef.current = false;
  if (timers === null || state.isFocusedRef.current) return;
  scheduleFeedPanelAutoScrollResume(state, timers);
};

export const handleFeedPanelFocus = (
  state,
  clearTimeoutFn = clearTimeout
) => {
  state.isFocusedRef.current = true;
  clearFeedPanelIdleTimeout(state, clearTimeoutFn);
};

export const handleFeedPanelBlur = (
  state,
  timers = {}
) => {
  state.isFocusedRef.current = false;
  if (timers === null || state.isHoveringRef.current) return;
  scheduleFeedPanelAutoScrollResume(state, timers);
};

export const runFeedPanelAutoScrollIfNeeded = (
  state,
  scrollEl,
  {
    force = false,
    behavior = "smooth",
    prefersReducedMotion = false,
    requestAnimationFrameFn =
      typeof requestAnimationFrame === "function"
        ? requestAnimationFrame
        : (callback) => callback(),
  } = {}
) => {
  if (!scrollEl || !state.followTailRef.current) return false;
  if (force) {
    state.shouldAutoScrollRef.current = true;
  }
  if (!state.shouldAutoScrollRef.current) return false;

  if (state.returnFrame != null) interruptFeedPanelAutoScroll(state);
  state.isAutoScrollingRef.current = true;
  const targetTop = Math.max(
    (scrollEl.scrollHeight ?? 0) - (scrollEl.clientHeight ?? 0),
    0
  );
  // Only an explicit trip back through history has a bounded duration.
  // Live arrivals keep the browser's existing smooth scrolling.
  if (behavior === "quick" && !prefersReducedMotion && scrollEl.scrollTo) {
    const from = scrollEl.scrollTop;
    const start = performance.now();
    const advance = (now) => {
      const remaining = Math.max(0, Math.min(1, 1 - (now - start) / 160));
      scrollEl.scrollTo({ top: targetTop - (targetTop - from) * remaining ** 3, behavior: "instant" });
      state.returnFrame = remaining > 0 ? requestAnimationFrameFn(advance) : null;
      if (!remaining) state.isAutoScrollingRef.current = false;
    };
    state.returnFrame = requestAnimationFrameFn(advance);
    return true;
  }
  const shouldUseSmoothScroll =
    !prefersReducedMotion &&
    behavior === "smooth" &&
    typeof scrollEl.scrollTo === "function";

  if (shouldUseSmoothScroll) {
    try {
      scrollEl.scrollTo({ top: targetTop, behavior: "smooth" });
    } catch (error) {
      scrollEl.scrollTop = targetTop;
    }
  } else {
    const previousScrollBehavior =
      scrollEl.style && typeof scrollEl.style === "object"
        ? scrollEl.style.scrollBehavior
        : null;

    if (previousScrollBehavior != null) {
      scrollEl.style.scrollBehavior = "auto";
    }
    scrollEl.scrollTop = targetTop;
    if (previousScrollBehavior != null) {
      scrollEl.style.scrollBehavior = previousScrollBehavior;
    }
  }

  requestAnimationFrameFn(() => {
    if (!shouldUseSmoothScroll || isAtBottom(scrollEl)) {
      state.isAutoScrollingRef.current = false;
    }
  });

  return true;
};

export const forceFeedPanelAutoScroll = (
  state,
  scrollEl,
  {
    clearTimeoutFn = clearTimeout,
    ...options
  } = {}
) => {
  clearFeedPanelIdleTimeout(state, clearTimeoutFn);
  return runFeedPanelAutoScrollIfNeeded(state, scrollEl, {
    ...options,
    force: true,
  });
};

export const cleanupFeedPanelScrollState = (state, clearTimeoutFn = clearTimeout) => {
  interruptFeedPanelAutoScroll(state, clearTimeoutFn);
};

export const scrollFeedPanelRowIntoView = (rowElement, viewport, rapid = false) => {
  if (!rowElement || !viewport) return false;
  // Long smooth scrolls can leave the log many turns behind the board.
  // Keep short single steps smooth and let reduced-motion CSS opt them out.
  const row = rowElement.getBoundingClientRect();
  const panel = viewport.getBoundingClientRect();
  const jump = row.top > panel.bottom + panel.height || row.bottom < panel.top - panel.height;
  rowElement.scrollIntoView({
    block: jump ? "center" : "nearest",
    behavior: jump || rapid ? "instant" : "auto",
  });
  return true;
};
