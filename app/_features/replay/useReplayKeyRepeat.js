"use client";

import { useEffect, useMemo } from "react";

// Commit the step in the key handler itself. The frame only reopens the gate,
// so releasing the key can never leave another step scheduled. Distinct taps
// always count, even if they arrive between the same two paints.
export function createReplayKeyGate({
  requestFrame = callback => window.requestAnimationFrame(callback),
  cancelFrame = id => window.cancelAnimationFrame(id),
} = {}) {
  let frame = null;
  const allowStep = ({ repeat }) => {
    if (frame !== null) return !repeat;
    frame = requestFrame(() => { frame = null; });
    return true;
  };
  const reset = () => {
    if (frame !== null) cancelFrame(frame);
    frame = null;
  };
  return { allowStep, reset };
}

export function useReplayKeyRepeat() {
  const gate = useMemo(() => createReplayKeyGate(), []);
  useEffect(() => gate.reset, [gate]);
  return gate.allowStep;
}
