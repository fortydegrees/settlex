import React, { useContext, useLayoutEffect, useRef, useState } from "react";
import { Presence } from "../../../ui/Presence";
import { observeElementSize } from "../../../ui/observeElementSize";
import { ResourceDisplayContext } from "../hud/resourceDisplay";
import { AnimatedCount } from "./AnimatedCount";
import { cardHeightForWidth } from "./CardStackLayout";
import { ResourceFace } from "./ResourceFace";
import { TradeTag } from "./TradeTag.jsx";
import { getResourceSlots, layoutResourceCards } from "./resourceHandLayout";
import "./ResourceHand.css";

function ResourceStack({ slot, themeId, readOnly, copyOrder, firstArrival }) {
  const { resource, count, cardWidth, step, visibleCount, showBadge } = slot;
  const reserved = Math.max(0, visibleCount - count);
  const badge = <span className="resource-stack-badge settlehex-hud-piece-count-badge" aria-hidden="true">
    <AnimatedCount value={count} animate={!readOnly} />
  </span>;
  return (
    <span className="resource-stack-faces" style={{ width: slot.faceWidth, height: cardHeightForWidth(cardWidth) }}>
      {Array.from({ length: visibleCount }, (_, i) => {
        const style = { width: cardWidth, transform: `translateX(${i * step}px)` };
        const anchor = i === visibleCount - 1 ? "" : undefined;
        return i < count
          ? <span key={copyOrder[i] ?? i} data-resource-copy={i} style={style}>
              <ResourceFace resource={resource} themeId={themeId} data-resource-anchor={anchor} />
            </span>
          : <span key={`arrival-${i}`} aria-hidden="true" data-resource-arrival={i - count}
              data-first-arrival={firstArrival || undefined} data-resource-anchor={anchor} style={style} />;
      })}
      {readOnly ? showBadge && badge : count > 0 && (
        <Presence as="span" show={showBadge} appear={false} className="resource-stack-count"
          style={{ right: reserved * step }}>{badge}</Presence>
      )}
    </span>
  );
}

function ResourceIconCount({ resource, count, themeId, compact }) {
  const number = <AnimatedCount value={count} className="resource-dock-count" ariaLabel={`${count} ${resource}`} />;
  return compact ? <>
    <ResourceFace resource={resource} themeId={themeId}
      className="h-6 w-6 object-contain drop-shadow-[0_1px_1px_rgba(15,23,42,0.38)] min-[400px]:h-7 min-[400px]:w-7" />
    <span className="type-hud-resource text-ink-hud-on-glass drop-shadow-[0_1px_1px_rgba(15,23,42,0.48)] min-[400px]:type-hud-resource-wide">
      {number}
    </span>
  </> : <>
    <span className="w-7 type-hud-resource-desktop text-center select-none text-ink-hud-on-glass mr-ui-1 drop-shadow-[0_1.2px_1.2px_rgba(0,0,0,0.8)]">
      {number}
    </span>
    <ResourceFace resource={resource} themeId={themeId} className="h-10 w-10 object-contain" />
  </>;
}

function ResourceItem({ slot, playerId, cards, compact, railWidth, themeId, readOnly, firstArrival, onResourceClick, last }) {
  const { resource, count, discardControl, tradeControl } = slot;
  const [copyOrder, setCopyOrder] = useState([]);
  const control = discardControl ?? tradeControl;
  const Tag = onResourceClick ? "button" : cards || compact ? "span" : "div";
  const id = `p${playerId}-${resource}`;
  const label = tradeControl ? `Give ${tradeControl.rate} ${resource.toLowerCase()}`
    : discardControl ? `Discard ${resource.toLowerCase()}, ${count} available`
    : onResourceClick ? `Trade ${resource}` : cards ? `${count} ${resource}` : undefined;
  const classes = [
    cards ? "resource-stack rounded-small"
      : compact ? "flex min-w-0 flex-1 flex-col items-center justify-end gap-ui-0.5 py-ui-1"
      : `flex items-center ${last ? "" : "mr-ui-6"}`,
    onResourceClick && "settlehex-ui-focus enabled:cursor-pointer",
    onResourceClick && compact && !cards && "mobile-resource-count-trigger rounded-small",
    control ? "resource-action-hand" : onResourceClick && !cards && "settlehex-hud-resource-trigger",
  ].filter(Boolean).join(" ");

  // Copies are interchangeable for the rules. Keep the other faces mounted
  // so they slide into the gap left by the actual card that was picked.
  const activate = event => {
    const copy = cards && discardControl && event.target.closest("[data-resource-copy]");
    if (!copy) return onResourceClick(resource);
    const index = Number(copy.dataset.resourceCopy);
    const keys = Array.from({ length: Math.max(copyOrder.length, count) }, (_, i) => copyOrder[i] ?? i);
    keys.push(...keys.splice(index, 1));
    setCopyOrder(keys);
    onResourceClick(resource, copy.querySelector("img"));
  };
  const stack = cards && <ResourceStack {...{ slot, themeId, readOnly, copyOrder, firstArrival }} />;
  const item = (
    <Tag id={cards ? undefined : id} className={classes}
      type={onResourceClick ? "button" : undefined}
      role={cards && !onResourceClick ? "img" : undefined}
      disabled={control && !control.enabled}
      aria-label={label}
      aria-description={onResourceClick && !discardControl ? `${count} ${resource} available` : undefined}
      data-resource-action-hand={!cards && (!compact || control) ? resource : undefined}
      data-discard-cards={cards && discardControl ? "" : undefined}
      data-empty={discardControl && count === 0 ? "true" : undefined}
      data-trade-lit={tradeControl?.enabled || undefined}
      data-allow-interaction={compact && onResourceClick ? "true" : undefined}
      onClick={onResourceClick ? activate : undefined}>
      {stack || <ResourceIconCount {...{ resource, count, themeId, compact }} />}
      <TradeTag tradeControl={tradeControl} />
    </Tag>
  );
  if (!cards) return item;
  // Closing a phone drawer restores the awards beside the hand. Keep the
  // slots inside the narrower rail even during the first frame of the move.
  const position = compact
    ? { left: `${100 * slot.left / railWidth}%`, width: `${100 * slot.width / railWidth}%` }
    : { transform: `translateX(${slot.left}px)`, width: slot.width };
  // During a selection the departing card is already in the drawer flight.
  // A normal spend can fade out in place. Scrubbing a replay must be immediate.
  return (
    <span id={id} data-resource-slot={resource} className="resource-card-slot"
      data-return-x={discardControl ? slot.left + (slot.width + slot.faceWidth - slot.cardWidth) / 2 : undefined}
      style={position} aria-hidden={!count || undefined}>
      {!count && stack}
      {control || readOnly ? count > 0 && item : (
        // Reserve the wrapper too. A card already flying into its slot
        // should not start a second entrance when the count catches up.
        <Presence as="span" show={count > 0 || firstArrival} appear={false} className="resource-stack-presence">
          {count > 0 && item}
        </Presence>
      )}
    </span>
  );
}

function EmptyResourceHand({ compact }) {
  return (
    <svg role="img" aria-label="No resources" className="resource-hand-outline"
      width={compact ? 150 : 180} height={compact ? 42 : 50} strokeLinecap="round">
      <rect x="1%" y="8%" width="98%" height="84%" rx="8" fillOpacity=".085"
        strokeDasharray={compact ? "2.75 3.25" : "3.25 4"} strokeWidth={compact ? 1 : 1.25} />
      {/* Only the frame narrows when development cards share the rail. */}
      <svg viewBox="-25 -25 50 50">
        <path d="M0 -9 8 -4.5V4.5L0 9 -8 4.5V-4.5Z" strokeLinejoin="round" strokeWidth="1.1"
          fill="var(--settlehex-ui-text-hud-on-glass)" fillOpacity=".19" />
        <path d="M-12.5 0h2 M10.5 0h2" />
      </svg>
    </svg>
  );
}

export function ResourceHand({
  counts, incoming, playerId, themeId, compact = false, readOnly = false, cardWidth,
  action, trade, canQuickTrade, onResourceClick, hasUnknown = false,
}) {
  const cards = useContext(ResourceDisplayContext) === "cards";
  const rail = useRef(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    if (cards) return observeElementSize(rail.current, "width", setWidth);
  }, [cards]);
  const resources = getResourceSlots({ counts, incoming, action, trade });
  const railWidth = width || (compact ? 216 : 376);
  const slots = cards ? layoutResourceCards(resources, railWidth, compact, cardWidth) : resources;
  const empty = cards && !slots.some(slot => slot.count) && !action && !trade && !hasUnknown;
  const items = slots.map((slot, index) => {
    const quick = !action && !trade && canQuickTrade?.(slot.resource);
    const interactive = !readOnly && (slot.discardControl || slot.tradeControl || quick);
    return <ResourceItem key={slot.resource} {...{ slot, playerId, cards, compact, railWidth, themeId, readOnly }}
      firstArrival={empty && slot.arriving > 0}
      last={index === slots.length - 1} onResourceClick={interactive ? onResourceClick : undefined} />;
  });
  if (!cards) return items;
  const outline = <EmptyResourceHand compact={compact} />;
  return (
    <div ref={rail} className="resource-card-hand" data-read-only={readOnly || undefined}
      data-compact={compact || undefined}
      data-stacked={slots.some(slot => slot.reserveBadge) || undefined}>
      {readOnly ? empty && outline : (
        <Presence as="span" show={empty} appear={false} className="resource-hand-empty">{outline}</Presence>
      )}
      {items}
    </div>
  );
}
