"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Banner } from "./Banner";
import { Presence } from "./Presence";
import { cn } from "./cn";

export function StatusBanner({
  variant = "neutral",
  title,
  body = null,
  actions = null,
  className = "",
  overlay = false,
  overlayClassName = "",
  show,
}) {
  // `show` makes the banner arrive and leave instead of popping (see Banner).
  const [mounted, setMounted] = useState(false);
  const banner = (
    <Banner
      variant={variant}
      title={title}
      body={body}
      actions={actions}
      className={className}
      show={show}
    />
  );

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!overlay) {
    return banner;
  }

  if (!mounted) {
    return null;
  }

  const overlayBanner = (
    <Banner
      variant={variant}
      title={title}
      body={body}
      actions={actions}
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
