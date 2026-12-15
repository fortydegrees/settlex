"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { Button } from "./Button";
import { InlineNotice } from "./InlineNotice";
import { AutoLoadTrigger } from "./AutoLoadTrigger";
import { describeListProgress } from "./pageKit";

const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

// Footer for a paged list: progress copy plus a solid "Load more" that waits
// in place. Appended rows stay still (bulk loads do not Arrive). With `error`
// the button retries and the message sits beside it. `autoLoad` also loads
// the next page as the footer scrolls near; it pauses on error until Try again.
//
// Keyboard focus survives both ways a page can arrive: the button stays
// focusable while it waits (tabbing onto it can start an auto-load), and when
// the last page removes it, focus moves to the progress copy rather than
// falling back to the top of the document.
export function LoadMore({ shown, total, hasMore, pending = false, error = "", onLoadMore, autoLoad = false }) {
  const { text, canLoadMore } = describeListProgress({ shown, total, hasMore });
  const progressRef = useRef(null);
  const buttonFocusedRef = useRef(false);
  const hadButtonRef = useRef(canLoadMore);

  // The ref's cleanup runs while the button is still in the document, so it
  // can tell whether the button held focus as it goes away.
  const trackButton = useCallback((node) => {
    if (!node) return undefined;
    buttonFocusedRef.current = false;
    return () => {
      buttonFocusedRef.current = document.activeElement === node;
    };
  }, []);

  useIsomorphicLayoutEffect(() => {
    const lostButton = hadButtonRef.current && !canLoadMore;
    hadButtonRef.current = canLoadMore;
    if (!lostButton || !buttonFocusedRef.current) return;
    buttonFocusedRef.current = false;
    const active = document.activeElement;
    if (!active || active === document.body) progressRef.current?.focus({ preventScroll: true });
  }, [canLoadMore]);

  if (!text && !canLoadMore) return null;
  return (
    <>
      {autoLoad && canLoadMore ? (
        <AutoLoadTrigger armed={!pending && !error} shown={shown} onLoadMore={onLoadMore} />
      ) : null}
      <div className="flex flex-col items-center gap-ui-2 px-ui-2 pb-ui-2 pt-ui-3 sm:flex-row sm:justify-between sm:px-ui-3">
        <p ref={progressRef} tabIndex={-1} className="type-caption text-ink-secondary outline-none" aria-live="polite">
          {text}
        </p>
        {canLoadMore ? (
          <div className="flex w-full flex-col items-center sm:w-auto sm:flex-row">
            <InlineNotice className="pb-ui-2 type-caption text-ink-danger sm:pr-ui-2 sm:pb-0">
              {error}
            </InlineNotice>
            <Button
              ref={trackButton}
              variant="secondary"
              size="sm"
              className="w-full sm:w-auto"
              pending={pending}
              pendingFocusable
              pendingLabel="Loading…"
              onClick={onLoadMore}
            >
              {error ? "Try again" : "Load more"}
            </Button>
          </div>
        ) : null}
      </div>
    </>
  );
}
