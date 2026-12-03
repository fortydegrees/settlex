import React from "react";

// The small tag on a hand tile while the trade drawer is open: the signed
// change once the tile has been given, otherwise the rate when it can be.
export function getTradeTag(tradeControl) {
  if (!tradeControl) return null;
  const { delta, enabled, rate } = tradeControl;
  if (delta) return { text: `${delta > 0 ? "+" : "−"}${Math.abs(delta)}`, tone: delta < 0 ? "out" : "in" };
  return enabled ? { text: `${rate}:1`, tone: rate < 4 ? "port" : "bank" } : null;
}

export function TradeTag({ tradeControl }) {
  const tag = getTradeTag(tradeControl);
  if (!tag) return null;
  return (
    <span
      className={`resource-action-trade-tag rounded-pill type-hud-card-copy ${tag.tone === "in" || tag.tone === "port" ? "mobile-primary-turn-button--end-turn" : ""}`}
      data-tone={tag.tone}
      aria-hidden="true"
    >{tag.text}</span>
  );
}
