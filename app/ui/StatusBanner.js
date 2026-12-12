"use client";

import React, { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Banner } from "./Banner";
import { Presence } from "./Presence";
import { getStatusSlot, subscribeStatusSlot } from "./StatusSlot";
import { cn } from "./cn";

export function StatusBanner({
  variant = "neutral",
  title,
  body = null,
  actions = null,
  onDismiss,
  onRetry,
  retrying,
  className = "",
  overlay = false,
  overlayClassName = "",
  show,
}) {
  // `show` makes the banner arrive and leave instead of popping (see Banner).
  const [mounted, setMounted] = useState(false);
  const pageSlot = useSyncExternalStore(subscribeStatusSlot, getStatusSlot, () => null);
  const banner = { variant, title, body, actions, onDismiss, onRetry, retrying };

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!overlay) {
    return <Banner {...banner} className={className} show={show} />;
  }

  if (!mounted) {
    return null;
  }

  // Site pages built on PageFrame offer a status slot under their header; an
  // overlay banner joins the page flow there instead of covering the header.
  // The slot registers itself (StatusSlot), so after a client navigation the
  // banner moves to the new page's slot, or back to the overlay.
  if (pageSlot) {
    const slotBanner = (
      <div className="flex justify-center pt-ui-4">
        <Banner
          {...banner}
          className={cn("w-full max-w-2xl", className)}
        />
      </div>
    );
    return createPortal(
      show === undefined ? slotBanner : (
        <Presence show={show} collapse>
          {show ? slotBanner : null}
        </Presence>
      ),
      pageSlot
    );
  }

  const overlayBanner = (
    <Banner
      {...banner}
      className={cn("pointer-events-auto w-full max-w-2xl", className)}
    />
  );

  return createPortal(
    <div
      className={cn(
        "pointer-events-none fixed inset-x-0 top-3 settlehex-ui-layer-status flex justify-center px-ui-4",
        overlayClassName
      )}
    >
      {show === undefined ? (
        overlayBanner
      ) : (
        <Presence show={show} className="flex w-full justify-center">
          {show ? overlayBanner : null}
        </Presence>
      )}
    </div>,
    document.body
  );
}
