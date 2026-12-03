"use client";

import React, { useEffect, useRef } from "react";

// Invisible marker at the foot of a paged list. When it scrolls within reach
// (a screen's worth of margin below the viewport) it asks for the next page,
// once per page: `armed` drops while a page loads or after an error, and a
// new `shown` count re-arms it, so a short page that still shows the marker
// keeps loading until the screen fills. The Load more button stays as the
// keyboard and fallback path.
export function AutoLoadTrigger({ armed, shown, onLoadMore, rootMargin = "0px 0px 480px 0px" }) {
  const markerRef = useRef(null);
  const loadRef = useRef(onLoadMore);
  loadRef.current = onLoadMore;

  useEffect(() => {
    const marker = markerRef.current;
    if (!armed || !marker || typeof IntersectionObserver === "undefined") return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        loadRef.current?.();
      },
      { rootMargin }
    );
    observer.observe(marker);
    return () => observer.disconnect();
  }, [armed, shown, rootMargin]);

  return <span ref={markerRef} aria-hidden="true" className="block h-px w-full" />;
}
