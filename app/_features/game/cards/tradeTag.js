import React from "react";
import "../board/Port.css";

export function TradeTag({ tradeControl }) {
  if (!tradeControl || (!tradeControl.enabled && !(tradeControl.delta < 0))) return null;
  const { rate } = tradeControl;
  if (rate !== 2 && rate !== 3) return null;
  return <span className="trade-rate-marker" aria-hidden="true">
    <span className="portBadge trade-rate-plaque type-hud-stack-count">{rate}:1</span>
  </span>;
}
