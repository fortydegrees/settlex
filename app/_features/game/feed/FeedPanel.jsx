import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  cleanupFeedPanelScrollState,
  createFeedPanelScrollState,
  forceFeedPanelAutoScroll,
  handleFeedPanelBlur,
  handleFeedPanelFocus,
  handleFeedPanelMouseEnter,
  handleFeedPanelMouseLeave,
  handleFeedPanelResize,
  interruptFeedPanelAutoScroll,
  handleFeedPanelScroll,
  runFeedPanelAutoScrollIfNeeded,
  scrollFeedPanelRowIntoView,
} from "./FeedPanelScrollState";

import { getFeedArrivalKey } from "./feedArrival";
import { updateDesktopFeedEdges } from "./desktopFeedEdges";

const joinClassNames = (...parts) => parts.filter(Boolean).join(" ");
const readPrefersReducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

const FeedPanelComponent = ({
  desktopFeed,
  renderScrollToLatest,
  title = "Feed",
  rows = [],
  renderRow,
  onCopy,
  footer = null,
  footerClassName = "settlehex-ui-feed-footer px-ui-3 py-ui-3",
  autoScrollKey = rows.length,
  resumeAutoScrollKey = null,
  autoScrollIdleMs,
  rootClassName = "fixed left-ui-4 bottom-ui-4 w-72 md:w-80 z-30 pointer-events-auto",
  panelClassName = "settlehex-ui-hud flex h-[20vh] flex-col select-text overflow-hidden",
  headerClassName = "settlehex-ui-feed-header px-ui-4 py-ui-2 type-action-small text-ink-secondary",
  contentWrapClassName = "min-h-0 flex-1 pb-ui-4",
  scrollViewportClassName = "h-full overflow-y-auto px-ui-4",
  scrollClassName = "feed-panel-scroll",
  fadeClassName = "feed-panel-fade",
  entryClassName = "feed-panel-entry",
  contentClassName = "space-y-ui-2 type-body-small pt-ui-2",
  trackPanelInteraction = false,
  activeRowKey = null,
  activeItemKey = activeRowKey,
  animateRows = true,
  arrivalMode = "live",
  followTail = arrivalMode === "live",
}) => {
  // Keep the last rendered identity list, not row contents or a second history.
  // Adjusting during render avoids a paint before the arrival classification;
  // unchanged keys retain the cue without restarting it on unrelated rerenders.
  const keys = useMemo(() => animateRows ? rows.filter((row) => row?.animateArrival !== false)
    .map((row, index) => String(row?.key ?? row?.id ?? index)) : [], [animateRows, rows]);
  const [arrival, setArrival] = useState(() => ({ keys, mode: arrivalMode, key: null }));
  if (arrival.mode !== arrivalMode || keys.length !== arrival.keys.length ||
      (keys !== arrival.keys && keys.some((key, index) => key !== arrival.keys[index]))) {
    setArrival({ keys, mode: arrivalMode,
      key: getFeedArrivalKey(arrival.keys, keys, arrivalMode === "live" && arrival.mode === "live") });
  }
  const scrollRef = useRef(null);
  const rowRefs = useRef(new Map());
  const stateRef = useRef(null);
  const hasMountedAutoScrollRef = useRef(false);
  if (!stateRef.current) {
    stateRef.current = createFeedPanelScrollState({ followTail });
  }
  stateRef.current.followTailRef.current = followTail;
  useLayoutEffect(() => {
    if (!desktopFeed) return;
    const viewport = scrollRef.current;
    const observer = new ResizeObserver(() => {
      handleFeedPanelResize(stateRef.current, viewport);
      updateDesktopFeedEdges(viewport, desktopFeed, stateRef.current);
    });
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [desktopFeed]);

  useLayoutEffect(() => {
    if (desktopFeed) updateDesktopFeedEdges(scrollRef.current, desktopFeed, stateRef.current);
  }, [desktopFeed, rows, followTail]);

  const forceScrollToBottom = ({ behavior = "smooth" } = {}) => {
    if (!scrollRef.current) return;
    forceFeedPanelAutoScroll(stateRef.current, scrollRef.current, {
      behavior,
      prefersReducedMotion: readPrefersReducedMotion(),
      requestAnimationFrameFn: requestAnimationFrame,
    });
  };

  // Retarget before paint so a pending scroll from the previous arrival
  // can't mistake the newly extended transcript for a manual scroll up.
  useLayoutEffect(() => {
    if (!scrollRef.current) return;
    runFeedPanelAutoScrollIfNeeded(stateRef.current, scrollRef.current, {
      behavior: hasMountedAutoScrollRef.current ? "smooth" : "auto",
      prefersReducedMotion: readPrefersReducedMotion(),
      requestAnimationFrameFn: requestAnimationFrame,
    });
    hasMountedAutoScrollRef.current = true;
  }, [autoScrollKey, followTail]);

  useEffect(() => {
    if (resumeAutoScrollKey == null || !scrollRef.current) return;
    forceScrollToBottom();
  }, [resumeAutoScrollKey]);

  const lastStepAt = useRef(-Infinity);
  useLayoutEffect(() => {
    if (activeRowKey == null) return;
    const now = performance.now();
    scrollFeedPanelRowIntoView(rowRefs.current.get(String(activeRowKey)), scrollRef.current, now - lastStepAt.current < 160);
    lastStepAt.current = now;
  }, [activeRowKey]);

  useEffect(() => {
    if (!followTail) cleanupFeedPanelScrollState(stateRef.current);
  }, [followTail]);

  useEffect(
    () => () => {
      cleanupFeedPanelScrollState(stateRef.current);
    },
    []
  );

  // The transcript stays mounted for scrolling, selection and copying. Moving
  // the replay cursor only replaces the highlighted row and restores the old one.
  const rowElements = useMemo(() => rows.map((row, index) => {
    const rowKey = String(row?.key ?? row?.id ?? index);
    return (
      <div
        key={rowKey}
        ref={(node) => {
          if (node) rowRefs.current.set(rowKey, node);
          else rowRefs.current.delete(rowKey);
        }}
        className={entryClassName}
        data-feed-arrival={arrival.key === rowKey ? "true" : undefined}
      >
        {renderRow ? renderRow(row, index, null) : row}
      </div>
    );
  }), [rows, entryClassName, arrival.key, renderRow]);
  const activeIndex = activeRowKey == null ? -1
    : rowElements.findIndex(element => element.key === String(activeRowKey));
  let content = rowElements;
  if (activeIndex >= 0) {
    content = rowElements.slice();
    const row = rows[activeIndex];
    content[activeIndex] = React.cloneElement(rowElements[activeIndex],
      { "data-feed-row-active": "true" },
      renderRow ? renderRow(row, activeIndex, String(activeItemKey)) : row
    );
  }
  const hasRows = rows.length > 0;
  const idleTimerConfig =
    autoScrollIdleMs === null
      ? null
      : {
          idleMs: autoScrollIdleMs,
          onIdleResume: forceScrollToBottom,
        };
  const panelInteractionProps = trackPanelInteraction
    ? {
        onMouseEnter: () => handleFeedPanelMouseEnter(stateRef.current),
        onMouseLeave: () =>
          handleFeedPanelMouseLeave(stateRef.current, idleTimerConfig),
        onFocusCapture: () => handleFeedPanelFocus(stateRef.current),
        onBlurCapture: () =>
          handleFeedPanelBlur(stateRef.current, idleTimerConfig),
      }
    : null;
  const viewportInteractionProps = trackPanelInteraction
    ? null
    : {
        onMouseEnter: () => handleFeedPanelMouseEnter(stateRef.current),
        onMouseLeave: () =>
          handleFeedPanelMouseLeave(stateRef.current, idleTimerConfig),
      };

  return (
    <div className={rootClassName} data-allow-interaction="true" onCopy={onCopy}>
      <div className={panelClassName} {...panelInteractionProps}>
        <div className={joinClassNames(headerClassName, "select-none")}>
          {title}
        </div>
        <div className={joinClassNames(contentWrapClassName, desktopFeed && "relative")}>
          <div
            ref={scrollRef}
            data-desktop-feed={desktopFeed}
            tabIndex={desktopFeed ? 0 : undefined}
            aria-label={desktopFeed ? title : undefined}
            className={joinClassNames(
              scrollClassName,
              fadeClassName,
              desktopFeed && "relative settlehex-ui-focus settlehex-ui-focus-inset",
              scrollViewportClassName
            )}
            onScroll={(event) => {
              const measured = handleFeedPanelScroll(stateRef.current, event.currentTarget);
              if (desktopFeed && measured) updateDesktopFeedEdges(event.currentTarget, desktopFeed, stateRef.current);
            }}
            onWheel={() => interruptFeedPanelAutoScroll(stateRef.current)}
            onTouchMove={() => interruptFeedPanelAutoScroll(stateRef.current)}
            onPointerDown={() => interruptFeedPanelAutoScroll(stateRef.current)}
            onKeyDown={(event) => {
              if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(event.key)) {
                interruptFeedPanelAutoScroll(stateRef.current);
              }
            }}
            {...viewportInteractionProps}
          >
            {hasRows ? (
              <div className={contentClassName}>
                {content}
              </div>
            ) : null}
          </div>
          {followTail && renderScrollToLatest && (
            <div className="settlehex-ui-feed-latest absolute bottom-ui-2 left-1/2 -translate-x-1/2">
              {renderScrollToLatest(() => {
                scrollRef.current.focus({ preventScroll: true });
                forceScrollToBottom({ behavior: "quick" });
                updateDesktopFeedEdges(scrollRef.current, desktopFeed, stateRef.current);
              })}
            </div>
          )}
        </div>
        {footer ? <div className={footerClassName}>{footer}</div> : null}
      </div>
    </div>
  );
};

export const FeedPanel = React.memo(FeedPanelComponent);
FeedPanel.displayName = "FeedPanel";
