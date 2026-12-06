import React from "react";
import "./TurnTableGlow.css";

/**
 * A faint light at the edges of the table while it is your turn. It is meant
 * to be felt rather than read: the seat ring, strip and dice carry the turn.
 */
export function TurnTableGlow({ on = false }) {
  return (
    <div
      className="turn-table-glow"
      data-on={on ? "true" : "false"}
      aria-hidden="true"
    />
  );
}
