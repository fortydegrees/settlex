"use client";

import React, { useEffect, useRef, useState } from "react";
import { mergePresenceKeys } from "./presenceStage";
import { Presence } from "./Presence";

// Keep a departing key beside its former neighbours until Presence finishes.
// Its last rendered row is inert throughout the exit. A returning key reopens
// the same Presence, so an interrupted exit reverses in place.
export function PresenceList({ children }) {
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; }, []);
  const current = new Map(React.Children.toArray(children).map((child) => [child.key, child]));
  const [previous, setPrevious] = useState(() => [...current.keys()]);
  const order = mergePresenceKeys(previous, [...current.keys()]);
  if (order.length !== previous.length || order.some((key, index) => key !== previous[index])) {
    setPrevious(order);
  }
  return order.map((key) => (
    <Presence key={key} show={current.has(key)} appear={mounted.current} collapse
      onExited={() => setPrevious((keys) => keys.filter((item) => item !== key))}>
      {current.get(key)}
    </Presence>
  ));
}
