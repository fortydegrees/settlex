import { CheckIcon } from "@heroicons/react/20/solid";
import React, { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { HeavyButton } from "../../../ui/HeavyButton";
import { STANDARD_RESOURCES } from "../../theme/gameAssets";
import { tradeHint } from "./tradeCopy";
import "./ResourceActionStrip.css";
import { TradeCardRows } from "./TradeCardRows";
import { useTradeBoardDismiss } from "./useTradeBoardDismiss";
import { ResourceFace } from "../cards/ResourceFace";
import { createResourceImage, resourceFaceAnchor } from "../effects/resourceFlight";
import { ResourcePickCount } from "./ResourcePickCount";
import { ResourceDisplayContext } from "./resourceDisplay";

function settleDiscardEntrance(hud) {
  // A quick pick or Enter needs the final slot positions even during the shake.
  if (!hud?.hasAttribute("data-discard-selecting")) return;
  for (const animation of hud.getAnimations?.({ subtree: true }) ?? []) {
    const drawerSlide = animation.transitionProperty === "transform" && animation.effect?.target?.matches(".resource-action-slide");
    if (drawerSlide || animation.animationName?.startsWith("discard-intro-")) animation.finish();
  }
}

function isTradeDrawerRising(hud) {
  const drawer = hud?.querySelector('.resource-action-strip[data-kind="trade"][data-open="true"]');
  return Boolean(drawer?.getAnimations?.().some((animation) => (
    animation.animationName === "discard-intro-reveal" && animation.playState !== "finished"
  )));
}

export function useResourceActionFlight(themeId, hudScale = 1) {
  const resourceDisplay = React.useContext(ResourceDisplayContext);
  const flightLayer = useRef(null);
  const flights = useRef(new Map());
  const pendingShift = useRef(null);
  const queuedGives = useRef([]);

  useEffect(() => {
    const activeFlights = flights.current;
    return () => {
      for (const { animation, ghost, slot } of activeFlights.values()) {
        animation.cancel();
        ghost.remove();
        delete slot.dataset.cardInFlight;
      }
      activeFlights.clear();
    };
  }, [themeId, resourceDisplay, hudScale]);

  useLayoutEffect(() => {
    if (!pendingShift.current) return;
    const { hud, from, firstSlot, timing, retarget } = pendingShift.current;
    pendingShift.current = null;
    retarget?.();
    from.forEach((before, offset) => {
      const card = hud.querySelector(`[data-resource-action-slot="${firstSlot + offset}"] img`);
      if (!card?.animate) return;
      const after = card.getBoundingClientRect();
      card.animate([{ transform: `translate(${(before.left - after.left) / hudScale}px, ${(before.top - after.top) / hudScale}px)` }, { transform: "none" }], timing);
    });
  });

  const playFlight = useCallback((resource, index, { reverse = false, face, origin } = {}) => {
    const layer = flightLayer.current;
    if (!layer) return;
    const hud = layer.parentElement;
    const handSlot = hud.querySelector(
      `[data-resource-slot="${resource}"], [data-resource-action-hand="${resource}"]`
    );
    const hand = resourceFaceAnchor(handSlot);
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
      if (target.bottom > bounds.bottom) lane.scrollTop += (target.bottom - bounds.bottom) / hudScale;
      else if (target.top < bounds.top) lane.scrollTop += (target.top - bounds.top) / hudScale;
    }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const prior = flights.current.get(index);
    const departingCard = slot.querySelector("img") ?? slot;
    const start = prior?.ghost.getBoundingClientRect() ?? origin ?? (reverse ? departingCard : face ?? hand).getBoundingClientRect();
    const end = (reverse ? hand : slot).getBoundingClientRect();
    const layerRect = layer.getBoundingClientRect();
    if (!start.width || !end.width) return;
    prior?.animation.cancel();

    const ghost = createResourceImage({ resource, themeId, resourceDisplay });
    const discardIcon = resourceDisplay === "icons" && !slot.matches("img");
    ghost.className = discardIcon ? "resource-action-flight-card discard-icon-flight" : "resource-action-flight-card";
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
    const { width, height } = (discardIcon ? ghost : slot).getBoundingClientRect();
    // Screen rectangles include the desktop HUD zoom. Transforms run inside it.
    ghost.style.width = `${width / hudScale}px`;
    ghost.style.height = `${height / hudScale}px`;
    const startScale = prior || (!reverse && resourceDisplay === "cards") ? start.width / width : reverse ? 1 : 0.65;
    const at = (rect, scale) => (
      `translate(${(rect.left + (rect.width - width) / 2 - layerRect.left) / hudScale}px, ${(rect.top + (rect.height - height) / 2 - layerRect.top) / hudScale}px) scale(${scale})`
    );
    if (!reverse) slot.dataset.cardInFlight = "true";
    const keyframes = (target, landingOnCard = false) => [
      { transform: at(start, startScale), opacity: 0.85 },
      { transform: at(target, landingOnCard ? target.width / width : reverse ? 0.54 : 1),
        opacity: reverse && !landingOnCard ? 0.45 : 1 },
    ];
    const animation = ghost.animate(keyframes(end), {
      duration: Number.parseFloat(sheetStyle.getPropertyValue("--settlehex-ui-motion-update")),
      easing,
    });
    let returning;
    if (reverse && resourceDisplay === "cards") {
      // Aim once at the final centre of the new card, even while its group
      // slides into place. Rewriting keyframes every frame can stall playback.
      pendingShift.current.retarget = () => {
        const face = resourceFaceAnchor(handSlot);
        if (face === hand || !face?.matches("img") || !handSlot.dataset.returnX) return;
        returning = face;
        face.dataset.cardInFlight = "true";
        const { top, width, height } = face.getBoundingClientRect();
        const rail = handSlot.parentElement.getBoundingClientRect();
        const left = rail.left + Number(handSlot.dataset.returnX) * hudScale - width / 2;
        animation.effect.setKeyframes(keyframes({ left, top, width, height }, true));
      };
    }
    flights.current.set(index, { animation, ghost, slot });
    const finish = () => {
      if (returning) delete returning.dataset.cardInFlight;
      ghost.remove();
      if (flights.current.get(index)?.animation !== animation) return;
      delete slot.dataset.cardInFlight;
      flights.current.delete(index);
    };
    animation.onfinish = finish;
    animation.oncancel = finish;
    if (reverse) delete slot.dataset.cardInFlight;
  }, [themeId, resourceDisplay, hudScale]);

  // Measure the outgoing copies now, while they're still in the hand. Their
  // matching slots in the offer will be mounted in the next layout pass.
  const queueGiveFlights = (resource, indexes) => {
    const hud = flightLayer.current?.parentElement;
    const faces = hud?.querySelectorAll(`[data-resource-slot="${resource}"] img`);
    const origins = Array.from(faces ?? []).slice(-indexes.length).map(face => face.getBoundingClientRect());
    indexes.forEach((index, i) => {
      queuedGives.current.push({ resource, index, origin: origins[i] ?? origins.at(-1) });
    });
  };
  useLayoutEffect(() => {
    const queued = queuedGives.current;
    queuedGives.current = [];
    queued.forEach(({ resource, index, origin }) => playFlight(resource, index, { origin }));
  });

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

  return { flightLayer, playFlight, queueGiveFlights, captureDiscardSlots, captureTradeSlots };
}

function DiscardSlots({ action, active, themeId, icons }) {
  return (
    <div className="resource-action-slots">
      {Array.from({ length: action.count }, (_, index) => {
        const resource = action.cards[index];
        return (
          <span className="resource-action-slot-rail" key={index}>
            <span data-resource-action-slot={index} className="resource-action-slot rounded-small" data-filled={resource ? "true" : undefined}>
              {resource && (
                <button
                  type="button"
                  aria-label={`Put back ${resource.toLowerCase()}`}
                  className={`resource-action-selected settlehex-ui-focus ${icons ? "settlehex-hud-dock-card rounded-control" : "rounded-small"}`}
                  disabled={!active || !action.editable}
                  onClick={() => action.putBack(index)}
                >
                  <ResourceFace resource={resource} themeId={themeId} data-discard-resource={resource} />
                  {action.editable && <ResourcePickCount count={1} showCount={false} showRemove />}
                </button>
              )}
            </span>
          </span>
        );
      })}
    </div>
  );
}

function ResourceActionHeading({ action }) {
  const discard = action.kind === "discard";
  const amount = `${action.count} resource${action.count === 1 ? "" : "s"}`;
  const instruction = discard
    ? action.selecting ? `Discard ${amount}` : "Discarded"
    : action.kind === "dev-monopoly" ? "Pick a resource to claim" : `Pick ${amount}`;
  return (
    <header className="resource-drawer-heading resource-action-heading">
      <h2 className="type-section">{instruction}</h2>
      {discard && action.selecting && <span aria-hidden="true"
        className="type-caption text-ink-hud-on-glass-muted tabular-nums">
        {action.cards.length} of {action.count}
      </span>}
    </header>
  );
}

function PickerResources({ action, active, themeId, icons }) {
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
              data-plenty-resource={!monopoly ? resource : undefined}
              className={`resource-action-bank-pick settlehex-ui-focus ${icons ? "resource-drawer-tile settlehex-hud-dock-card" : "rounded-small"} ${selected ? "selected" : ""}`}
              disabled={!canPick}
              onClick={() => action.pick(resource)}
            >
              <ResourceFace resource={resource} themeId={themeId} />
              {bankCount != null && <span aria-hidden="true" className="resource-action-bank-stock type-hud-card-copy">{bankCount}</span>}
            </button>
            {!monopoly && <ResourcePickCount count={selected} resource={resource}
              onRemove={canUndo ? () => action.putBack(action.cards.lastIndexOf(resource)) : undefined} />}
          </span>
        );
      })}
    </div>
  );
}

export function ResourceActionStrip({ current, lastAction, themeId, playFlight, motionRef, dockAvailable = true }) {
  const resourceDisplay = React.useContext(ResourceDisplayContext);
  const icons = resourceDisplay === "icons";
  const action = current ?? lastAction;
  const active = Boolean(current);
  const timeoutCards = current?.timeout ? current.cards : null;
  useLayoutEffect(() => {
    timeoutCards?.forEach((resource, index) => playFlight(resource, index));
  }, [playFlight, timeoutCards]);
  const position = useRef(null);
  useTradeBoardDismiss(current?.kind === "trade" && current.editable, current?.close, position);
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
    if (opened === wasTradeOpen.current || (!opened && !dockAvailable)) return;
    wasTradeOpen.current = opened;
    if (document.documentElement.dataset.settlehexInput === "pointer") return;
    const focused = document.activeElement;
    if (focused && focused !== document.body && !focused.closest("[inert]")) return;
    const hud = position.current?.closest("[data-player-action-hud], [data-mobile-player-cockpit]");
    hud?.querySelector(opened ? "[data-trade-lit]" : '[data-dock-action="trade"]')?.focus();
  }, [openTradeKey, dockAvailable]);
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
    ? action.selecting && !action.cards.length ? "Tap your cards below" : ""
    : monopoly ? action.cards[0] ?? "Choose a resource"
    : action.cards.length ? `${action.cards.length} of ${action.count}` : `Pick ${action.count}`;
  const canConfirm = active && action.canConfirm;
  const confirmed = (discard || trade) && !action.selecting;

  const confirm = (
    <HeavyButton
      aria-label={trade ? (confirmed ? "Cards traded" : "Confirm trade") : confirmed ? "Cards discarded" : discard ? "Confirm discard" : `Confirm ${title}`}
      disabled={!canConfirm}
      className="resource-action-confirm rounded-control"
      faceClassName="resource-action-confirm-face"
      data-ready={canConfirm} data-confirmed={confirmed} onClick={action.confirm}>
      <span aria-hidden="true" className="resource-confirm-idle settlehex-hud-dock-card" />
      <span aria-hidden="true" className="resource-confirm-ready mobile-primary-turn-button--end-turn border" />
      <CheckIcon className="resource-action-check h-6 w-6" aria-hidden="true" />
    </HeavyButton>
  );
  return (
    <div
      ref={position}
      data-resource-display={resourceDisplay}
      id={active && kind === "picker" ? "local-resource-choice-drawer" : undefined}
      className="resource-action-strip-position"
      data-kind={kind}
    >
      <div ref={motionRef} className="resource-action-slide" data-open={active}>
        <div
          role="group"
          aria-label={trade ? "Trade with the bank" : discard ? `Discard ${action.count} cards` : title}
          aria-busy={action.pending || undefined}
          data-plenty-effect={action.kind === "dev-yop" ? action.effectId : undefined}
          className={`resource-action-strip settlehex-hud-glass ${discard ? "text-ink-hud-on-glass" : "resource-drawer-light"}${trade ? " offer-panel" : ""}`}
          data-open={active}
          data-kind={kind}
          data-layout={trade ? "rows" : undefined}
          data-discarded={confirmed || undefined}
          data-timeout={active && action.timeout ? "true" : undefined}
          onAnimationEnd={(event) => {
            if (action.timeout && event.target === event.currentTarget && event.animationName === "resource-action-timeout-settle") {
              action.finishTimeout();
            }
          }}
          inert={!active || undefined}
        >
          {trade ? <TradeCardRows action={action} themeId={themeId} confirm={confirm} icons={icons} /> : <>
            <ResourceActionHeading action={action} />
            {discard ? <DiscardSlots action={action} active={active} themeId={themeId} icons={icons} /> : <PickerResources action={action} active={active} themeId={themeId} icons={icons} />}
            {confirm}
          </>}
        </div>
      </div>
      <span className="sr-only" role="status" aria-live="polite">
        {!active && (!confirmed || discard) ? "" : trade ? subtitle || title : monopoly ? action.cards[0] ? `${action.cards[0]} selected` : subtitle
          : action.selecting ? `${action.cards.length} of ${action.count} selected` : subtitle || title}
      </span>
    </div>
  );
}
