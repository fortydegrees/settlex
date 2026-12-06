/* eslint-disable @next/next/no-img-element */
import React, { createContext, useContext, useLayoutEffect } from "react";
import { ArrowRightIcon, CheckIcon, PlusIcon } from "@heroicons/react/20/solid";
import { STANDARD_RESOURCES } from "../../theme/gameAssets";
import { getResourceIconPath, getThemedSvgPath } from "../../theme/themes";
import { countActionResources } from "../../game/hud/resourceActionSelection";

export const TradeStudyLayout = createContext("icons");

export function Art({ resource, themeId, card, ...props }) {
  const src = card ? getThemedSvgPath(themeId, `cards/resource/card_${resource.toLowerCase()}.svg`)
    : getResourceIconPath(themeId, resource);
  return <img src={src} alt="" draggable="false" {...props} />;
}

function useHandAlignment(ref, active) {
  useLayoutEffect(() => {
    if (!active) return;
    const wrap = ref.current;
    const hud = wrap.closest("[data-player-action-hud], [data-mobile-player-cockpit]");
    const buttons = STANDARD_RESOURCES.map(resource => hud?.querySelector(`[data-resource-action-hand="${resource}"]`));
    if (buttons.some(button => !button)) return;
    const align = () => {
      const centres = buttons.map(button => {
        const rect = button.getBoundingClientRect();
        return rect.left + rect.width / 2;
      });
      const spacing = (centres[4] - centres[0]) / 4;
      if (spacing <= 0) return;
      const width = Math.min(window.innerWidth - 12, Math.max(300, spacing * 5 + 16));
      const left = Math.max(6, Math.min(window.innerWidth - width - 6, (centres[0] + centres[4] - width) / 2));
      wrap.style.width = width + "px";
      wrap.style.left = (left - wrap.offsetParent.getBoundingClientRect().left) + "px";
      wrap.style.setProperty("--bank-left", (centres[0] - left - spacing / 2) + "px");
      wrap.style.setProperty("--bank-width", spacing * 5 + "px");
    };
    align();
    const observer = new ResizeObserver(align);
    [hud, wrap.offsetParent, ...buttons].forEach(node => observer.observe(node));
    window.addEventListener("resize", align);
    return () => { observer.disconnect(); window.removeEventListener("resize", align); };
  }, [ref, active]);
}

export function StudyDrawer({ action, active, themeId, positionRef }) {
  const cards = useContext(TradeStudyLayout) === "cards";
  const give = countActionResources(action.trade.give);
  const take = countActionResources(action.trade.receive);
  const given = Object.keys(give);
  const received = Object.keys(take);
  const currency = given.length === 1 ? given[0] : null;
  const left = action.capacity - action.trade.receive.length;
  useHandAlignment(positionRef, active);
  const summary = counts => Object.entries(counts).map(([key, n]) => n + " " + key.toLowerCase()).join(" and ");
  let slot = 0;
  return (
    <div ref={positionRef} className="resource-action-strip-position study-position" data-kind="trade">
      <section className="study-panel resource-action-strip settlehex-hud-glass" data-kind="trade" data-open={active}
        data-layout={cards ? "cards" : "icons"} aria-label="Trade with the bank" inert={!active || undefined}>
        <header className="study-header">
          <h2 className="type-hud-primary">{active ? "Trade" : action.completed ? "Traded" : "Trade"}</h2>
          <div className="study-ticket type-label" aria-label="Trade offer">
            {given.length > 0 && <>
              {given.map(r => <button key={r} type="button" className="study-amount settlehex-ui-focus" disabled={!action.editable}
                aria-label={`Take back ${action.rates[r]} ${r.toLowerCase()}`} title={`Take back ${action.rates[r]} ${r.toLowerCase()}`} onClick={() => action.takeBack(r)}>
                {give[r]}<Art themeId={themeId} resource={r} data-trade-side={cards ? undefined : "give"} data-trade-resource={cards ? undefined : r} />
              </button>)}
              <ArrowRightIcon className="study-exchange" aria-hidden="true" />
              {received.map(r => <span className="study-amount" key={r}>{take[r]}<Art themeId={themeId} resource={r} /></span>)}
              {left > 0 && <span className="study-question" aria-label={`Choose ${left} more`}>{left > 1 ? left + " × " : ""}?</span>}
            </>}
          </div>
          <button type="button" className="study-confirm mobile-primary-turn-button--end-turn settlehex-ui-heavy settlehex-ui-focus rounded-control"
            disabled={!active || !action.canConfirm} aria-label="Confirm trade" onClick={action.confirm}>
            <CheckIcon aria-hidden="true" />
          </button>
        </header>
        <div className="study-bank" role="group" aria-label="Bank">
          <span className="study-bank-label type-caption">Bank</span>
          {STANDARD_RESOURCES.map(r => {
            const n = take[r] ?? 0;
            const empty = action.bank && !action.bank[r];
            return <div className="study-cell" key={r}>
              <button type="button" className="study-option settlehex-ui-focus" aria-pressed={Boolean(n)}
                disabled={!action.editable || (!n && !action.canReceive(r))}
                aria-label={n ? `Put back one ${r.toLowerCase()}` : `Receive ${r.toLowerCase()}${currency ? " for " + action.rates[currency] + " " + currency.toLowerCase() : ""}`}
                onClick={() => n ? action.unreceive(r) : action.receive(r)}>
                <Art resource={r} card={cards} themeId={themeId} className="study-item" data-trade-resource={n ? r : undefined} data-trade-side={n ? "receive" : undefined} />
                {n > 0 && <span className="study-selected type-caption">{n === 1 ? <CheckIcon /> : n}</span>}
                {empty ? <small className="type-caption">Empty</small> : currency && !give[r] ? <small className="type-caption">{action.rates[currency]}<Art resource={currency} themeId={themeId} /></small> : null}
              </button>
              {n > 0 && left > 0 && action.editable && action.canReceive(r) &&
                <button className="study-more settlehex-ui-focus" aria-label={`Receive another ${r.toLowerCase()}`} onClick={() => action.receive(r)}><PlusIcon /></button>}
            </div>;
          })}
        </div>
        {cards && given.length > 0 && <div className="study-stacks" aria-label="Cards offered">{given.map(r =>
          <button key={r} className="study-stack settlehex-ui-focus" disabled={!action.editable} onClick={() => action.takeBack(r)} aria-label={`Take back ${action.rates[r]} ${r.toLowerCase()}`}>
            {Array.from({ length: give[r] }, (_, i) => <Art key={i} themeId={themeId} resource={r} card data-resource-action-slot={slot++} data-trade-resource={r} data-trade-side="give" />)}
          </button>)}</div>}
        <span className="sr-only" role="status">{given.length ? `Offering ${summary(give)}. ${received.length ? "Receiving " + summary(take) + "." : ""} ${left ? "Choose " + left + " from the bank." : ""}` : "Choose a resource to give from your hand."}</span>
      </section>
    </div>
  );
}
