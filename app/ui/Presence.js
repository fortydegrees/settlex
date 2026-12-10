"use client";

import React, { useEffect, useRef, useState } from "react";
import { cn } from "./cn";
import { PRESENCE_SETTLE_MS, nextPresenceStage, settlePresenceStage } from "./presenceStage";

// Interaction grammar: Open/Arrive in, Close out (docs/agent/DESIGN_SYSTEM.md).
// Mounting fades and drops in through CSS @starting-style; hiding keeps the
// last shown children on screen for the exit, then unmounts. Callers pass
// `show` and may stop rendering their content once it is false: Presence
// remembers what it last showed. `collapse` also folds the height, for
// messages in the page flow, so nothing below jumps.
export { PRESENCE_SETTLE_MS, nextPresenceStage, settlePresenceStage } from "./presenceStage";

const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true;

export function Presence({
  show,
  collapse = false,
  appear = true,
  as: Tag = "div",
  className = "",
  children = null,
  onExited,
  ...rest
}) {
  const [stage, setStage] = useState(() => {
    if (!show) return "closed";
    return appear ? "entering" : "open";
  });
  const keptChildren = useRef(children);
  if (show) keptChildren.current = children;

  useEffect(() => {
    setStage((current) => nextPresenceStage(current, show));
  }, [show]);

  useEffect(() => {
    if (stage !== "entering" && stage !== "exiting") return undefined;
    const delay = prefersReducedMotion() ? 0 : PRESENCE_SETTLE_MS[stage];
    const timer = window.setTimeout(() => setStage(settlePresenceStage), delay);
    return () => window.clearTimeout(timer);
  }, [stage]);

  useEffect(() => {
    if (!show && stage === "closed") onExited?.();
  }, [show, stage, onExited]);

  if (!show && stage === "closed") return null;

  const content = show ? children : keptChildren.current;

  // createElement rather than JSX keeps this importable by node-run tests.
  return React.createElement(
    Tag,
    {
      ...rest,
      className: cn(collapse ? "settlehex-ui-presence-collapse" : "settlehex-ui-presence", className),
      "data-open": show ? "true" : "false",
      "data-stage": stage,
      inert: show ? undefined : true,
    },
    collapse ? React.createElement("div", { className: "settlehex-ui-presence-body" }, content) : content
  );
}
