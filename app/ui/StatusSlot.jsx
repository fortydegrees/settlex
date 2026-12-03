"use client";

import React, { useLayoutEffect, useRef } from "react";

// The page's status slot (under a PageFrame header) registers itself here
// while mounted, so an overlay StatusBanner that outlives a client navigation
// follows the new page's slot instead of portalling into a removed one.
let currentSlot = null;
const listeners = new Set();

const notify = () => listeners.forEach((listener) => listener());

export function registerStatusSlot(node) {
  currentSlot = node;
  notify();
  return () => {
    // The next page's slot may have registered first; only clear our own.
    if (currentSlot !== node) return;
    currentSlot = null;
    notify();
  };
}

export function getStatusSlot() {
  return currentSlot;
}

export function subscribeStatusSlot(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function StatusSlot({ className }) {
  const ref = useRef(null);
  useLayoutEffect(() => registerStatusSlot(ref.current), []);
  return <div ref={ref} data-settlehex-status-slot="" className={className} />;
}
