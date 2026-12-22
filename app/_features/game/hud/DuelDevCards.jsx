import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { ChevronDownIcon } from "@heroicons/react/20/solid";
import Image from "../../../ui/NextImage";
import { AnimatedCount } from "../cards/AnimatedCount";
import { DevCardDisplay } from "../cards/DevCardDisplay";
import { DEV_CARD_SVGS, getMobileDevCardButtonState } from "../cards/devCardDisplayUtils";
import { needsFan } from "./desktopDuelLayout";
import "./DuelDevCards.css";

// Keep measuring the natural row even inside the closed tray. Never use
// the animated width of the fan itself to decide when to unfold.
function useFoldedHand(root, groups, cardWidth) {
  const [folded, setFolded] = useState(false);
  useLayoutEffect(() => {
    const node = root.current;
    const grid = node.closest("[data-desktop-duel] .player-action-layout");
    const turn = grid?.querySelector(".player-action-turn-controls");
    const row = node.querySelector(".devcard-box");
    if (!turn || !row) return;
    const hand = node.closest(".player-action-hand");
    const bay = node.closest(".player-action-dev-bay");
    const divider = node.previousElementSibling;
    function measure() {
      const dividerStyle = getComputedStyle(divider);
      const margin = parseFloat(dividerStyle.marginLeft) + parseFloat(dividerStyle.marginRight);
      const gap = parseFloat(getComputedStyle(grid).columnGap);
      setFolded(needsFan({
        groups, cardWidth, gap, width: grid.clientWidth, turn: turn.offsetWidth,
        base: hand.offsetWidth - bay.offsetWidth,
        bay: row.offsetWidth + divider.offsetWidth + margin,
      }));
    }
    measure();
    const observer = new ResizeObserver(measure);
    for (const part of [grid, hand, turn, bay, row]) observer.observe(part);
    return () => observer.disconnect();
  }, [root, groups, cardWidth]);
  return folded;
}

export function DuelDevCards({ drawerBusy, expanded, setExpanded, trayMotionRef, ...display }) {
  const { cards, playableCountsByType, incomingCard, containerRef, playerId } = display;
  const { totalCount, groups, previewType, hasPlayableCards } = getMobileDevCardButtonState({ cards, playableCountsByType });
  const panel = useId();
  const root = useRef(null);
  const button = useRef(null);
  const setButton = useCallback(node => {
    button.current = node;
    if (typeof containerRef === "function") containerRef(node);
    else if (containerRef) containerRef.current = node;
  }, [containerRef]);
  const folded = useFoldedHand(root, groups.length, display.cardWidth) && groups.length >= 2;
  const blocked = drawerBusy || Boolean(incomingCard || display.activeCardType);
  const open = folded && !blocked && expanded;
  const [entry, setEntry] = useState("idle");

  function reveal() {
    if (open) return;
    // During an interrupted exit the dock is still tucked away.
    setEntry(trayMotionRef ? "reverse" : "open");
    setExpanded(true);
  }

  useLayoutEffect(() => {
    if (!folded) setEntry("idle");
    if (!folded || blocked) setExpanded(false);
  }, [folded, blocked, setExpanded]);
  useEffect(() => {
    if (!open) return;
    function outside(event) {
      if (!root.current?.contains(event.target)) setExpanded(false);
    }
    function escape(event) {
      if (event.key !== "Escape") return;
      const restore = root.current?.contains(document.activeElement);
      setExpanded(false);
      if (restore) button.current?.focus({ preventScroll: true });
    }
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", outside);
    window.addEventListener("keydown", escape, true);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("focusin", outside);
      window.removeEventListener("keydown", escape, true);
    };
  }, [open, setExpanded]);

  // Use a playable card as the face of the fan, like the compact hand.
  const peek = groups.filter(g => g.type !== previewType).slice(0, 2).map(g => g.type);
  return (
    <div ref={root} className="duel-dev-hand" data-folded={folded}>
      {folded && (
        <button className="duel-dev-hand__fan settlehex-ui-focus rounded-control"
          type="button" disabled={blocked} id={`p${playerId}-devcards`}
          ref={setButton}
          data-playable={hasPlayableCards && !blocked}
          aria-label={`Development cards: ${totalCount}`}
          aria-expanded={open} aria-controls={panel} data-allow-interaction="true"
          onClick={() => open ? setExpanded(false) : reveal()}
          onKeyDown={e => {
            if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
            e.preventDefault();
            reveal();
            requestAnimationFrame(() => {
              const row = root.current;
              (row?.querySelector(".devcard-playable") ?? row?.querySelector(".devcard-card"))?.focus();
            });
          }}>
          <span className="duel-dev-hand__cards" aria-hidden="true">
            {[...peek, previewType].map((type, i) =>
              <Image key={type} src={DEV_CARD_SVGS[type]} width={display.cardWidth} height={64} alt=""
                data-devcard-arrival={incomingCard && i === peek.length ? "" : undefined} />)}
          </span>
          <span className="duel-dev-hand__count settlehex-hud-piece-count-badge" aria-hidden="true">
            <AnimatedCount className="settlehex-hud-piece-count-badge__value" value={totalCount} />
          </span>
          <span className="duel-dev-hand__close settlehex-hud-piece-count-badge" aria-hidden="true">
            <ChevronDownIcon className="h-5 w-5" />
          </span>
        </button>
      )}
      <div id={panel} className="duel-dev-hand__window" inert={folded && !open}
        role={folded ? "group" : undefined} aria-label={folded ? "Choose a development card" : undefined}>
        <div ref={trayMotionRef} className={folded ? "resource-action-slide" : undefined}
          data-open={open} data-entry={entry}>
          <div className={folded ? "duel-dev-hand__row resource-action-strip settlehex-hud-glass resource-drawer-light" : undefined}
            data-open={open}>
            <DevCardDisplay {...display} containerRef={folded ? null : containerRef}
              incomingCard={folded ? null : incomingCard}
              playerId={folded ? null : playerId}
              onPlayCard={(type, trigger) => {
                display.onPlayCard?.(type, trigger);
                setExpanded(false);
              }} />
          </div>
        </div>
      </div>
    </div>
  );
}
