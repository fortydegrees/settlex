import React from "react";
import { countActionResources } from "../../game/hud/resourceActionSelection";
import { BankCards, OfferStacks, TradeHeader } from "../../game/hud/TradeCardRows";

export function OfferTray({ action, themeId, confirm, icons }) {
  const given = countActionResources(action.trade.give);
  const received = countActionResources(action.trade.receive);
  const remaining = action.capacity - action.trade.receive.length;
  return <>
    <TradeHeader completed={action.completed} />
    <BankCards tray {...{ action, themeId, icons, received, remaining }} />
    <div className="offer-tray">
      <span className="offer-label type-label">Get</span>
      <OfferStacks counts={received} side="receive" {...{ action, themeId, icons }} emptyHint={action.capacity ? "Pick a bank card" : "—"} />
      <span className="offer-label type-label">Give</span>
      <OfferStacks counts={given} side="give" {...{ action, themeId, icons }} />
      {confirm}
    </div>
  </>;
}
