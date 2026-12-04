/* eslint-disable @next/next/no-img-element */
import { ArrowDownIcon, ArrowUpIcon, CheckIcon, PlusIcon, XMarkIcon } from "@heroicons/react/24/solid";
import React, { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { STANDARD_RESOURCES } from "../../theme/gameAssets";
import {
  getClassicResourceIconPath,
  getClassicSvgPath,
  getResourceIconPath,
  getThemedSvgPath,
  handleThemeImageError,
} from "../../theme/themes";
import { tradeGiveCaption, tradeHint } from "./tradeCopy";
import "./ResourceActionStrip.css";

const CARD_ART = {
  Wood: "card_wood.svg",
  Brick: "card_brick.svg",
  Sheep: "card_sheep.svg",
  Wheat: "card_wheat.svg",
  Ore: "card_ore.svg",
};
const cardPath = (resource) => `cards/resource/${CARD_ART[resource]}`;
const presenceClass = "settlehex-ui-motion-presence resource-action-presence";

function settleDiscardEntrance(hud) {
  // A quick pick or Enter needs the final slot positions even during the shake.
  if (!hud?.hasAttribute("data-discard-selecting")) return;
  for (const animation of hud.getAnimations?.({ subtree: true }) ?? []) {
    if (animation.animationName?.startsWith("discard-intro-")) animation.finish();
  }
}

function isTradeDrawerRising(hud) {
  const drawer = hud?.querySelector('.resource-action-strip[data-kind="trade"][data-open="true"]');
  return Boolean(drawer?.getAnimations?.().some((animation) => (
    animation.animationName === "discard-intro-reveal" && animation.playState !== "finished"
  )));
}

export function useResourceActionFlight(themeId) {
  const flightLayer = useRef(null);
  const flights = useRef(new Map());
  const pendingShift = useRef(null);

  useEffect(() => {
    const activeFlights = flights.current;
    return () => {
      for (const { animation } of activeFlights.values()) animation.cancel();
      activeFlights.clear();
    };
  }, [themeId]);

  useLayoutEffect(() => {
    if (!pendingShift.current) return;
    const { hud, from, firstSlot, timing } = pendingShift.current;
    pendingShift.current = null;
    from.forEach((before, offset) => {
      const card = hud.querySelector(`[data-resource-action-slot="${firstSlot + offset}"] img`);
      if (!card?.animate) return;
      const after = card.getBoundingClientRect();
      card.animate([{ transform: `translate(${before.left - after.left}px, ${before.top - after.top}px)` }, { transform: "none" }], timing);
    });
  });

  const playFlight = useCallback((resource, index, reverse = false) => {
    const layer = flightLayer.current;
    if (!layer) return;
    const hud = layer.parentElement;
    const hand = hud.querySelector(`[data-resource-action-hand="${resource}"] img`);
    const slot = hud.querySelector(`[data-resource-action-slot="${index}"]`);
    if (!hand || !slot) return;

    settleDiscardEntrance(hud);
    // Cards given as the trade drawer opens ride up inside it from behind the
    // hand, so they need no flight of their own.
    if (!reverse && isTradeDrawerRising(hud)) return;
    // Long hands can wrap inside a scrollable phone drawer. Reveal a new pick
    // before measuring its landing point, including with reduced motion.
    const lane = slot.closest(".resource-action-slots");
    if (lane && lane.scrollHeight > lane.clientHeight) {
      const bounds = lane.getBoundingClientRect();
      const target = slot.getBoundingClientRect();
      if (target.bottom > bounds.bottom) lane.scrollTop += target.bottom - bounds.bottom;
      else if (target.top < bounds.top) lane.scrollTop += target.top - bounds.top;
    }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const prior = flights.current.get(index);
    const departingCard = slot.querySelector("img") ?? slot;
    const start = prior?.ghost.getBoundingClientRect() ?? (reverse ? departingCard : hand).getBoundingClientRect();
    const end = (reverse ? hand : slot).getBoundingClientRect();
    const layerRect = layer.getBoundingClientRect();
    if (!start.width || !end.width) return;
    prior?.animation.cancel();

    const ghost = document.createElement("img");
    const path = cardPath(resource);
    ghost.src = getThemedSvgPath(themeId, path);
    ghost.onerror = (event) => handleThemeImageError(event, getClassicSvgPath(path));
    ghost.className = "resource-action-flight-card";
    ghost.alt = "";
    layer.append(ghost);
    if (typeof ghost.animate !== "function") {
      ghost.remove();
      return;
    }

    const sheetStyle = window.getComputedStyle(layer);
    const easing = sheetStyle.getPropertyValue("--settlehex-ui-motion-settle").trim() || "ease-out";
    if (reverse) {
      const from = Array.from(hud.querySelectorAll("[data-resource-action-slot]"))
        .slice(index + 1)
        .flatMap((nextSlot) => {
          if (!nextSlot.dataset.filled) return [];
          const nextIndex = Number(nextSlot.dataset.resourceActionSlot);
          flights.current.get(nextIndex)?.animation.cancel();
          delete nextSlot.dataset.cardInFlight;
          return [nextSlot.querySelector("img").getBoundingClientRect()];
        });
      pendingShift.current = {
        hud, from, firstSlot: index,
        timing: { duration: Number.parseFloat(sheetStyle.getPropertyValue("--settlehex-ui-motion-resize")), easing },
      };
    }
    const { width, height } = slot.getBoundingClientRect();
    ghost.style.width = `${width}px`;
    ghost.style.height = `${height}px`;
    const startScale = prior ? start.width / width : reverse ? 1 : 0.65;
    const at = (rect, scale) => (
      `translate(${rect.left + (rect.width - width) / 2 - layerRect.left}px, ${rect.top + (rect.height - height) / 2 - layerRect.top}px) scale(${scale})`
    );
    if (!reverse) slot.dataset.cardInFlight = "true";
    const animation = ghost.animate(
      [
        { transform: at(start, startScale), opacity: 0.85 },
        { transform: at(end, reverse ? 0.54 : 1), opacity: reverse ? 0.45 : 1 },
      ],
      {
        duration: Number.parseFloat(sheetStyle.getPropertyValue("--settlehex-ui-motion-update")),
        easing,
      },
    );
    flights.current.set(index, { animation, ghost });
    const finish = () => {
      ghost.remove();
      if (flights.current.get(index)?.animation !== animation) return;
      delete slot.dataset.cardInFlight;
      flights.current.delete(index);
    };
    animation.onfinish = finish;
    animation.oncancel = finish;
    if (reverse) delete slot.dataset.cardInFlight;
  }, [themeId]);

  const captureDiscardSlots = () => {
    // Enter can confirm while the last pick is still travelling into the tray.
    for (const { animation } of flights.current.values()) animation.finish();
    const hud = flightLayer.current?.parentElement;
    settleDiscardEntrance(hud);
    const faces = hud?.querySelectorAll(
      '.resource-action-strip[data-open="true"] img[data-discard-resource]'
    );
    const lane = faces?.[0]?.closest(".resource-action-slots");
    const visible = lane && lane.scrollHeight > lane.clientHeight ? lane.getBoundingClientRect() : null;
    return Array.from(faces ?? [], (face) => {
      const rect = face.getBoundingClientRect();
      // Cards in scrolled-away rows leave from the closest edge of the drawer.
      const top = visible ? Math.max(visible.top, Math.min(rect.top, visible.bottom - rect.height)) : rect.top;
      return { resource: face.dataset.discardResource, face, rect: { left: rect.left, top, width: rect.width, height: rect.height } };
    });
  };

  const captureTradeSlots = () => {
    // Confirm can land while a give card is still travelling into the drawer.
    for (const { animation } of flights.current.values()) animation.finish();
    const hud = flightLayer.current?.parentElement;
    const faces = hud?.querySelectorAll('.resource-action-strip[data-open="true"] img[data-trade-resource]');
    return Array.from(faces ?? [], (face) => ({
      resource: face.dataset.tradeResource,
      side: face.dataset.tradeSide,
      face,
      rect: (({ left, top, width, height }) => ({ left, top, width, height }))(face.getBoundingClientRect()),
    }));
  };

  return { flightLayer, playFlight, captureDiscardSlots, captureTradeSlots };
}

function DiscardSlots({ action, active, themeId }) {
  return (
    <div className="resource-action-slots">
      {Array.from({ length: action.count }, (_, index) => {
        const resource = action.cards[index];
        const path = resource ? cardPath(resource) : null;
        return (
          <span className="resource-action-slot-rail" key={index}>
            <span data-resource-action-slot={index} className="resource-action-slot rounded-small" data-filled={resource ? "true" : undefined}>
              {resource && (
                <button
                  type="button"
                  aria-label={`Put back ${resource.toLowerCase()}`}
                  className="resource-action-selected settlehex-ui-focus rounded-small"
                  disabled={!active || !action.editable}
                  onClick={() => action.putBack(index)}
                >
                  <img
                    data-discard-resource={resource}
                    src={getThemedSvgPath(themeId, path)} alt="" draggable={false}
                    onError={(event) => handleThemeImageError(event, getClassicSvgPath(path))}
                  />
                  {action.editable && <span className="resource-action-remove rounded-pill" aria-hidden="true"><XMarkIcon className="h-4 w-4" /></span>}
                </button>
              )}
            </span>
          </span>
        );
      })}
    </div>
  );
}

function PickerResources({ action, active, themeId }) {
  const monopoly = action.kind === "dev-monopoly";
  return (
    <div className="resource-action-bank" data-single-pick={monopoly || undefined}>
      {STANDARD_RESOURCES.map((resource) => {
        const canPick = active && action.canPick(resource);
        const selected = action.selected(resource);
        const bankCount = monopoly ? null : action.bankCount(resource);
        const canUndo = active && action.editable;
        return (
          <span key={resource} className="resource-action-bank-item">
            <button
              type="button"
              aria-label={`Pick ${resource.toLowerCase()}${bankCount == null ? "" : `, ${bankCount} in the bank`}`}
              aria-pressed={Boolean(selected)}
              className={`resource-action-bank-pick settlehex-hud-dock-card settlehex-ui-focus rounded-control ${canPick ? "enabled" : ""} ${selected ? "selected" : ""}`}
              disabled={!canPick}
              onClick={() => action.pick(resource)}
            >
              <img
                src={getResourceIconPath(themeId, resource)} alt="" draggable={false}
                onError={(event) => handleThemeImageError(event, getClassicResourceIconPath(resource))}
              />
              {bankCount != null && <span aria-hidden="true" className="resource-action-bank-stock type-hud-card-copy">{bankCount}</span>}
            </button>
            {!monopoly && selected > 0 && (
              canUndo ? (
                <button
                  type="button"
                  className="resource-action-bank-count settlehex-hud-piece-count-badge settlehex-ui-focus rounded-pill"
                  aria-label={`Clear one ${resource.toLowerCase()} pick`}
                  onClick={() => action.putBack(action.cards.lastIndexOf(resource))}
                >
                  {selected}
                </button>
              ) : <span className="resource-action-bank-count settlehex-hud-piece-count-badge rounded-pill" aria-hidden="true">{selected}</span>
            )}
          </span>
        );
      })}
    </div>
  );
}

function TradeCard({ resource, themeId, side, slot }) {
  const path = cardPath(resource);
  return (
    <img
      data-trade-resource={resource} data-trade-side={side}
      data-resource-action-slot={slot}
      src={getThemedSvgPath(themeId, path)} alt="" draggable={false}
      onError={(event) => handleThemeImageError(event, getClassicSvgPath(path))}
    />
  );
}

function TradeLanes({ action, active, themeId }) {
  const given = STANDARD_RESOURCES.filter((resource) => action.trade.give.includes(resource));
  const bankKinds = STANDARD_RESOURCES.filter((resource) => !given.includes(resource));
  // Once every pick is used the other bank cards dim, but stay live: a tap replaces the last pick.
  const picksFull = action.capacity > 0 && action.trade.receive.length === action.capacity;
  // Give cards are numbered in the order they are drawn: grouped by kind.
  let slot = 0;
  return (
    <div className="resource-action-trade">
      <span className="resource-action-trade-caption type-hud-card-copy">From the bank</span>
      <div className="resource-action-trade-bank">
        {bankKinds.map((resource) => {
          const picked = action.trade.receive.filter((card) => card === resource).length;
          const empty = action.bank && (action.bank[resource] ?? 0) === 0;
          const canPick = active && action.canReceive(resource);
          const canPickAnother = picked > 0 && canPick && action.trade.receive.length < action.capacity;
          return (
            <span key={resource} className="relative inline-flex">
              <button
                type="button"
                className="resource-action-trade-pick settlehex-ui-focus rounded-small"
                data-picked={picked > 0 || undefined} data-empty={empty || undefined}
                data-waiting={action.trade.give.length === 0 || undefined}
                data-spare={(picksFull && !picked) || undefined}
                aria-pressed={picked > 0}
                aria-label={empty ? `${resource}, none left in the bank` : picked ? `Unpick ${resource.toLowerCase()}` : `Get ${resource.toLowerCase()}`}
                disabled={!active || !action.editable || (!picked && !canPick)}
                onClick={() => (picked ? action.unreceive(resource) : action.receive(resource))}
              >
                <TradeCard resource={resource} themeId={themeId} side={picked ? "receive" : "bank"} />
                {picked > 1 && <span className="resource-action-trade-count settlehex-hud-piece-count-badge rounded-pill" aria-hidden="true">{picked}</span>}
                {empty && <span className="resource-action-trade-empty rounded-pill type-hud-card-copy" aria-hidden="true">0 left</span>}
                {picked > 0 && <span className="resource-action-trade-arrow mobile-primary-turn-button--end-turn" data-direction="in" aria-hidden="true"><ArrowDownIcon className="h-3.5 w-3.5" /></span>}
              </button>
              {canPickAnother && (
                <button type="button" className="resource-action-trade-add settlehex-hud-piece-count-badge settlehex-ui-focus rounded-pill"
                  aria-label={`Get another ${resource.toLowerCase()}`} onClick={() => action.receive(resource)}>
                  <PlusIcon className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </span>
          );
        })}
      </div>
      <div className="resource-action-trade-give">
        {given.length === 0 && <span className="resource-action-trade-slot rounded-small" aria-hidden="true" />}
        {given.map((resource) => {
          const cards = action.trade.give.filter((card) => card === resource);
          return (
            <button
              key={resource} type="button"
              className="resource-action-trade-stack settlehex-ui-focus rounded-small"
              aria-label={`Take back ${cards.length} ${resource.toLowerCase()}`}
              disabled={!active || !action.editable}
              onClick={() => action.takeBack(resource)}
            >
              {cards.map((card) => <TradeCard key={slot} resource={card} themeId={themeId} side="give" slot={slot++} />)}
              <span className="resource-action-trade-arrow" data-direction="out" aria-hidden="true"><ArrowUpIcon className="h-3.5 w-3.5" /></span>
              {action.editable && <span className="resource-action-remove rounded-pill" aria-hidden="true"><XMarkIcon className="h-4 w-4" /></span>}
            </button>
          );
        })}
      </div>
      <span className="resource-action-trade-caption type-hud-card-copy">{tradeGiveCaption(action)}</span>
    </div>
  );
}

export function ResourceActionStrip({ current, lastAction, themeId, playFlight }) {
  const action = current ?? lastAction;
  const active = Boolean(current);
  const timeoutCards = current?.timeout ? current.cards : null;
  useLayoutEffect(() => {
    timeoutCards?.forEach((resource, index) => playFlight(resource, index));
  }, [playFlight, timeoutCards]);
  const position = useRef(null);
  const pickerKey = current?.editable && (current.kind === "dev-yop" || current.kind === "dev-monopoly") ? current.key : null;
  const pickerReady = Boolean(pickerKey && current.canConfirm);
  useLayoutEffect(() => {
    if (!pickerKey || document.documentElement.dataset.settlehexInput !== "keyboard") return;
    const drawer = position.current;
    const focused = document.activeElement;
    if (drawer?.contains(focused) && !focused.disabled) return;
    // A keyboard play can remove its trigger. The last Plenty pick also
    // disables the resource buttons, so focus passes to the ready confirm.
    drawer?.querySelector(pickerReady ? ".resource-action-confirm:enabled" : ".resource-action-bank-pick:enabled")?.focus();
  }, [pickerKey, pickerReady]);
  const openTradeKey = current?.kind === "trade" ? current.key : null;
  const wasTradeOpen = useRef(false);
  useEffect(() => {
    // The dock hides while trading, so focus that was on it, or in the drawer, has
    // nowhere to stay. A keyboard user lands on the first card they can give when
    // the drawer opens, and back on Trade when it closes.
    const opened = Boolean(openTradeKey);
    if (opened === wasTradeOpen.current) return;
    wasTradeOpen.current = opened;
    if (document.documentElement.dataset.settlehexInput === "pointer") return;
    const focused = document.activeElement;
    if (focused && focused !== document.body && !focused.closest("[inert]")) return;
    const hud = position.current?.closest("[data-player-action-hud], [data-mobile-player-cockpit]");
    hud?.querySelector(opened ? "[data-trade-lit]" : '[data-dock-action="trade"]')?.focus();
  }, [openTradeKey]);
  if (!action) return null;

  const discard = action.kind === "discard";
  const trade = action.kind === "trade";
  const monopoly = action.kind === "dev-monopoly";
  const kind = trade ? "trade" : discard ? "discard" : "picker";
  const title = trade
    ? action.selecting ? "Trade" : "Traded"
    : discard
    ? action.selecting ? `Discard ${action.count}` : "Discarded"
    : action.kind === "dev-yop" ? "Year of Plenty" : "Monopoly";
  const subtitle = trade
    ? action.selecting ? tradeHint(action) : ""
    : discard
    ? !action.selecting ? action.waitingFor ? `Waiting for ${action.waitingFor}` : ""
      : action.cards.length ? "" : "Tap your cards below"
    : monopoly ? action.cards[0] ?? "Choose a resource"
    : action.cards.length ? `${action.cards.length} of ${action.count}` : `Pick ${action.count}`;
  const canConfirm = active && action.canConfirm;
  const confirmed = (discard || trade) && !action.selecting;

  return (
    <div
      ref={position}
      id={active && kind === "picker" ? "local-resource-choice-drawer" : undefined}
      className="resource-action-strip-position"
      data-kind={kind}
    >
      <div
        role="group"
        aria-label={trade ? "Trade with the bank" : discard ? `Discard ${action.count} cards` : title}
        aria-busy={action.pending || undefined}
        className={`${presenceClass} resource-action-strip settlehex-hud-glass text-ink-hud-on-glass`}
        data-open={active}
        data-kind={kind}
        data-discarded={confirmed || undefined}
        data-timeout={active && action.timeout ? "true" : undefined}
        onAnimationEnd={(event) => {
          if (action.timeout && event.target === event.currentTarget && event.animationName === "resource-action-timeout-settle") {
            action.finishTimeout();
          }
        }}
        inert={!active || undefined}
      >
        <div className="resource-action-copy">
          <div className="type-hud-primary whitespace-nowrap">{title}</div>
          {subtitle && <div className="resource-action-subtitle type-hud-card-copy truncate" title={subtitle}>{subtitle}</div>}
          <span className="sr-only" role="status" aria-live="polite">
            {trade ? subtitle || title
              : monopoly ? action.cards[0] ? `${action.cards[0]} selected` : subtitle
              : action.selecting ? `${action.cards.length} of ${action.count} selected` : subtitle || title}
          </span>
        </div>
        {trade ? <TradeLanes action={action} active={active} themeId={themeId} />
          : discard ? <DiscardSlots action={action} active={active} themeId={themeId} />
          : <PickerResources action={action} active={active} themeId={themeId} />}
        {trade && (
          <button
            type="button" aria-label="Close trade" data-trade-close
            className="resource-action-trade-close settlehex-hud-dock-card settlehex-ui-focus rounded-pill"
            disabled={!active || !action.editable}
            onClick={action.close}
          >
            <XMarkIcon className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          aria-label={trade ? (confirmed ? "Cards traded" : "Confirm trade") : confirmed ? "Cards discarded" : discard ? "Confirm discard" : `Confirm ${title}`}
          disabled={!canConfirm}
          className={`resource-action-confirm settlehex-ui-focus text-ink-hud-on-glass rounded-control ${!trade && canConfirm
            ? "settlehex-ui-heavy mobile-primary-turn-button--end-turn border"
            : "settlehex-hud-dock-card"}`}
          data-ready={canConfirm}
          data-confirmed={confirmed}
          onClick={action.confirm}
        >
          {trade && <span aria-hidden="true" className="resource-action-confirm-fill mobile-primary-turn-button mobile-primary-turn-button--end-turn rounded-control" />}
          <CheckIcon className="resource-action-check h-6 w-6" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
