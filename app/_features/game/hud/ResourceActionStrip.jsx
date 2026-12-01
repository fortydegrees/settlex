/* eslint-disable @next/next/no-img-element */
import { CheckIcon, XMarkIcon } from "@heroicons/react/24/solid";
import React, { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { STANDARD_RESOURCES } from "../../theme/gameAssets";
import {
  getClassicResourceIconPath,
  getClassicSvgPath,
  getResourceIconPath,
  getThemedSvgPath,
  handleThemeImageError,
} from "../../theme/themes";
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

  return { flightLayer, playFlight, captureDiscardSlots };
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
  return (
    <div className="resource-action-bank">
      {STANDARD_RESOURCES.map((resource) => {
        const canPick = active && action.canPick(resource);
        const selected = action.selected(resource);
        const bankCount = action.kind === "dev-yop" ? action.bankCount(resource) : null;
        const canUndo = active && action.editable && selected > 0 && action.kind === "dev-yop";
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
            {selected > 0 && (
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

export function ResourceActionStrip({ current, lastAction, themeId, playFlight }) {
  const action = current ?? lastAction;
  const active = Boolean(current);
  const timeoutCards = current?.timeout ? current.cards : null;
  useLayoutEffect(() => {
    timeoutCards?.forEach((resource, index) => playFlight(resource, index));
  }, [playFlight, timeoutCards]);
  if (!action) return null;

  const discard = action.kind === "discard";
  const title = discard
    ? action.selecting ? `Discard ${action.count}` : "Discarded"
    : action.kind === "dev-yop" ? "Year of Plenty" : "Monopoly";
  const subtitle = discard
    ? !action.selecting ? action.waitingFor ? `Waiting for ${action.waitingFor}` : ""
      : action.cards.length ? `${action.cards.length} of ${action.count}` : "Tap your cards below"
    : action.cards.length ? `${action.cards.length} of ${action.count}` : `Pick ${action.count}`;
  const canConfirm = active && action.canConfirm;
  const confirmed = discard && !action.selecting;

  return (
    <div className="resource-action-strip-position" data-kind={discard ? "discard" : "picker"}>
      <div
        role="group"
        aria-label={discard ? `Discard ${action.count} cards` : title}
        aria-busy={action.pending || undefined}
        className={`${presenceClass} resource-action-strip settlehex-hud-glass text-ink-hud-on-glass`}
        data-open={active}
        data-kind={discard ? "discard" : "picker"}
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
          <div className="resource-action-subtitle type-hud-card-copy truncate" title={subtitle}>{subtitle}</div>
          <span className="sr-only" role="status" aria-live="polite">
            {action.selecting ? `${action.cards.length} of ${action.count} selected` : subtitle || title}
          </span>
        </div>
        {discard ? <DiscardSlots action={action} active={active} themeId={themeId} /> : <PickerResources action={action} active={active} themeId={themeId} />}
        <button
          type="button"
          aria-label={confirmed ? "Cards discarded" : discard ? "Confirm discard" : `Confirm ${title}`}
          disabled={!canConfirm}
          className="resource-action-confirm settlehex-hud-dock-card settlehex-ui-focus text-ink-hud-on-glass rounded-control"
          data-ready={canConfirm}
          data-confirmed={confirmed}
          onClick={action.confirm}
        >
          <span aria-hidden="true" className="resource-action-confirm-fill mobile-primary-turn-button mobile-primary-turn-button--end-turn rounded-control" />
          <CheckIcon className="resource-action-check h-6 w-6" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
