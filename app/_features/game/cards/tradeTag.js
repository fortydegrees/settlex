import React, { createContext, useContext } from "react";
import "../board/Port.css";

export const TradeRatePreview = createContext("ports");

export function TradeTag({ tradeControl }) {
  const rateDisplay = useContext(TradeRatePreview);
  if (!tradeControl || (!tradeControl.enabled && !(tradeControl.delta < 0))) return null;
  const { rate } = tradeControl;
  if (rateDisplay === "ports") {
    if (rate !== 2 && rate !== 3) return null;
    return <span className="trade-rate-marker" aria-hidden="true">
      <span className="portBadge trade-rate-plaque type-hud-stack-count">{rate}:1</span>
    </span>;
  }
  return <span className="offer-hand-rate type-caption" aria-hidden="true">{rate}:1</span>;
}
