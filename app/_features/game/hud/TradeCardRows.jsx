import React from "react";
import { BuildingLibraryIcon } from "@heroicons/react/20/solid";
import { STANDARD_RESOURCES } from "../../theme/gameAssets";
import { countActionResources } from "./resourceActionSelection";
import { DrawerResourceFace } from "./DrawerResourceFace";
import { ResourcePickCount } from "./ResourcePickCount";
import { TradeFlowDivider } from "./TradeFlowDivider";
import "./TradeCardRows.css";

function TradeHeader({ completed }) {
  return <header className="resource-drawer-heading offer-header">
    <h2 className="type-section">{completed ? "Traded" : "Trade"}</h2>
    <span className="offer-counterparty type-caption"><BuildingLibraryIcon aria-hidden="true" />Bank</span>
  </header>;
}

function BankCards({ action, themeId, received, remaining, icons }) {
  return <div className="offer-bank-cards" role="group" aria-label="Choose from the bank">
    {STANDARD_RESOURCES.map(kind => {
      const n = received[kind] ?? 0;
      const selected = n > 0;
      const empty = action.bank && !action.bank[kind];
      // At capacity a new pick replaces the last one. Picking that same tile would do nothing.
      const disabled = !action.editable || !action.canReceive(kind) || (!remaining && action.trade.receive.at(-1) === kind);
      const name = kind.toLowerCase();
      return <div className="offer-pick-wrap" key={kind} data-flow-side={selected ? "receive" : undefined} data-flow-resource={kind}>
        <button className={`offer-pick settlehex-ui-focus ${icons ? "resource-drawer-tile settlehex-hud-dock-card" : ""} ${icons && selected ? "selected" : ""}`} type="button" disabled={disabled}
          aria-label={empty ? `${kind}, none left in the bank` : `Get ${name}`}
          aria-pressed={selected}
          data-bank-pick={kind} data-picked={selected || undefined} data-spare={action.capacity > 0 && !remaining && !selected || undefined}
          onClick={() => action.receive(kind)}>
          <DrawerResourceFace resource={kind} themeId={themeId} icons={icons} data-trade-resource={selected ? kind : undefined} data-trade-side={selected ? "receive" : undefined} />
          {empty && <span className="offer-empty type-caption">Empty</span>}
        </button>
        <ResourcePickCount count={n} resource={kind} onRemove={action.editable ? () => action.unreceive(kind) : undefined} />
      </div>;
    })}
  </div>;
}

function OfferStacks({ counts, action, themeId, icons }) {
  let slot = 0;
  const kinds = STANDARD_RESOURCES.filter(kind => counts[kind]);
  return <div className="offer-stacks">
    {kinds.map(kind => {
      const quantity = counts[kind];
      // Compress large batches inside a single stack while keeping every flight target.
      const step = Math.min(.55, 2.1 / Math.max(1, quantity - 1)) + "rem";
      return <button key={kind} className={`offer-stack settlehex-ui-focus ${icons ? "resource-drawer-tile settlehex-hud-dock-card" : ""}`} type="button" disabled={!action.editable}
        data-flow-side="give" data-flow-resource={kind}
        data-resource-pick-count=""
        aria-label={`Take back ${action.rates[kind]} ${kind.toLowerCase()}`}
        onClick={() => action.takeBack(kind)}>
        <span className="offer-fan" style={{ "--settlehex-trade-fan-overlap": `calc(${step} - var(--stack-card))` }}>
          {Array.from({ length: quantity }, (_, i) =>
            <DrawerResourceFace key={i} resource={kind} themeId={themeId} icons={icons} data-trade-side="give" data-trade-resource={kind}
              data-resource-action-slot={slot++} />)}
        </span>
        <ResourcePickCount count={quantity} showCount={quantity > 1} showRemove={action.editable} />
      </button>;
    })}
  </div>;
}

export function TradeCardRows({ action, themeId, confirm, icons }) {
  const given = countActionResources(action.trade.give);
  const received = countActionResources(action.trade.receive);
  const remaining = action.capacity - action.trade.receive.length;
  return <>
    <TradeHeader completed={action.completed} />
    <div className="offer-get-row">
      <BankCards {...{ action, themeId, received, remaining, icons }} />
    </div>
    {!action.selecting
      ? <div className="offer-divider" aria-hidden="true"><span className="settlehex-ui-log-rule inset-x-0" /></div>
      : <TradeFlowDivider give={action.trade.give} receive={action.trade.receive} icons={icons} />}
    <div className="offer-give-row" role="group" aria-label="Resources you give">
      <OfferStacks counts={given} {...{ action, themeId, icons }} />
      {confirm}
    </div>
  </>;
}
