"use client";

import React, { useEffect, useRef } from "react";
import { createAutoLoadWatcher } from "./pageKit";

// Invisible marker at the foot of a paged list. When it scrolls within reach
// (a screen's worth of margin below the viewport) it asks for the next page.
// The watcher decides when: once per list size, never while `armed` is false
// (a page loading, or an error waiting for Try again). The Load more button
// stays as the keyboard and fallback path.
export function AutoLoadTrigger({ armed, shown, onLoadMore, rootMargin = "0px 0px 480px 0px" }) {
  const markerRef = useRef(null);
  const watcherRef = useRef(null);

  useEffect(() => {
    const watcher = createAutoLoadWatcher(markerRef.current, { rootMargin });
    watcherRef.current = watcher;
    return () => {
      watcher.dispose();
      watcherRef.current = null;
    };
  }, [rootMargin]);

  useEffect(() => {
    watcherRef.current?.update({ armed, shown, onLoadMore });
  });

  return <span ref={markerRef} aria-hidden="true" className="block h-px w-full" />;
}
