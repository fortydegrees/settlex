import React, { useCallback, useEffect, useRef, useState } from "react";
import { HeavyButton } from "../../../ui/HeavyButton";
import { usePressSound } from "../../../ui/pressSounds";

const joinClassNames = (...parts) => parts.filter(Boolean).join(" ");
const END_TURN_HOLD_MS = 1000;

export function MobilePrimaryTurnButton({
  mode = "inactive",
  canRoll = false,
  canEnd = false,
  onRoll,
  onEndTurn,
  onHaptic,
  isBusy = false,
  holdToEndTurn = true,
}) {
  const isRoll = mode === "roll";
  const isEndTurn = mode === "endTurn";
  const requiresHold = isEndTurn && holdToEndTurn;

  const isEnabled = isRoll ? canRoll : canEnd;
  const label = isRoll ? "Roll Dice" : "End Turn";
  const ariaLabel = isRoll ? "Roll dice" : requiresHold ? "Hold to end turn" : "End turn";
  const onClick = isRoll ? onRoll : onEndTurn;
  const [isHolding, setIsHolding] = useState(false);
  const holdTimerRef = useRef(null);
  // The thump plays at touch and again at release, around the hold fill.
  const endTurnPressSound = usePressSound("low-thumps", {
    enabled: isEndTurn && isEnabled && !isBusy,
  });

  const clearHold = useCallback(() => {
    if (holdTimerRef.current != null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setIsHolding(false);
  }, []);

  const canHold = requiresHold && isEnabled && !isBusy && Boolean(onEndTurn);
  useEffect(() => {
    if (canHold) return clearHold;
  }, [canHold, clearHold]);

  const confirmEndTurn = useCallback(() => {
    if (!canHold) return;
    clearHold();
    onHaptic?.({ name: "ui:end-turn:hold:confirm" });
    onEndTurn();
  }, [canHold, clearHold, onEndTurn, onHaptic]);

  const startEndTurnHold = useCallback(() => {
    if (!canHold) return;
    clearHold();
    setIsHolding(true);
    onHaptic?.({ name: "ui:end-turn:hold:start" });
    holdTimerRef.current = window.setTimeout(confirmEndTurn, END_TURN_HOLD_MS);
  }, [canHold, clearHold, confirmEndTurn, onHaptic]);

  const handleClick = useCallback(
    (event) => {
      if (requiresHold) {
        event.preventDefault();
        return;
      }
      if (isEnabled && !isBusy) {
        onHaptic?.({ name: isRoll ? "ui:roll:press" : "ui:action:press" });
        onClick?.();
      }
    },
    [isBusy, isEnabled, isRoll, requiresHold, onClick, onHaptic]
  );

  const handlePointerDown = useCallback(
    (event) => {
      if (!isEndTurn) return;
      if (event.button !== 0 || !event.isPrimary) return clearHold();
      endTurnPressSound.onPointerDown(event);
      if (!requiresHold) return;
      event.preventDefault();
      event.currentTarget.setPointerCapture?.(event.pointerId);
      startEndTurnHold();
    },
    [clearHold, endTurnPressSound, isEndTurn, requiresHold, startEndTurnHold]
  );

  // Pointer capture keeps delivering moves to the button after the finger
  // has slid outside. A player should still be able to slide off to cancel.
  const handlePointerMove = useCallback((event) => {
    if (holdTimerRef.current == null) return;
    const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) {
      clearHold();
    }
  }, [clearHold]);

  const handlePointerUp = useCallback(
    (event) => {
      if (!requiresHold) return;
      event.preventDefault();
      event.currentTarget.releasePointerCapture?.(event.pointerId);
      clearHold();
    },
    [clearHold, requiresHold]
  );

  const handleContextMenu = useCallback(
    (event) => {
      if (!isEndTurn) return;
      event.preventDefault();
    },
    [isEndTurn]
  );

  const handleKeyDown = useCallback(
    (event) => {
      if (!isEndTurn) return;
      if (event.key !== " " && event.key !== "Enter") return;
      if (event.repeat) return event.preventDefault();
      endTurnPressSound.onKeyDown(event);
      if (!requiresHold) return;
      event.preventDefault();
      startEndTurnHold();
    },
    [endTurnPressSound, isEndTurn, requiresHold, startEndTurnHold]
  );

  const handleKeyUp = useCallback(
    (event) => {
      if (!isEndTurn) return;
      if (event.key !== " " && event.key !== "Enter") return;
      endTurnPressSound.onKeyUp(event);
      if (!requiresHold) return;
      event.preventDefault();
      clearHold();
    },
    [clearHold, endTurnPressSound, isEndTurn, requiresHold]
  );

  if (!isRoll && !isEndTurn) return null;

  return (
    <HeavyButton
      className={joinClassNames(
        "mobile-primary-turn-button h-[3.85rem] w-full touch-none type-hud-primary max-[380px]:h-[3.25rem] max-[380px]:type-hud-primary-compact",
        !isEnabled && "cursor-not-allowed opacity-55"
      )}
      faceClassName={joinClassNames(
        "settlehex-ui-motion-arrive overflow-hidden border px-ui-6",
        isRoll ? "mobile-primary-turn-button--roll" : "mobile-primary-turn-button--end-turn"
      )}
      aria-label={ariaLabel}
      disabled={!isEnabled || isBusy}
      aria-busy={isBusy || undefined}
      onClick={handleClick}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerMove={requiresHold ? handlePointerMove : undefined}
      onPointerCancel={clearHold}
      onPointerLeave={clearHold}
      onLostPointerCapture={clearHold}
      onBlur={clearHold}
      onContextMenu={handleContextMenu}
      onKeyDown={handleKeyDown}
      onKeyUp={handleKeyUp}
      data-mobile-primary-turn-button={mode}
      data-hold-to-confirm={requiresHold || undefined}
      data-allow-interaction="true"
      data-hold-active={isEndTurn && isHolding ? "true" : undefined}
      // Pointer capture can drop :active, so the hold keeps the press down itself.
      data-pressed={isEndTurn && isHolding ? "true" : undefined}
    >
      {requiresHold ? (
        <span
          className={joinClassNames(
            "mobile-primary-turn-button__hold pointer-events-none absolute inset-y-0 left-0 w-full origin-left transition-transform ease-linear",
            isHolding ? "scale-x-100" : "scale-x-0 duration-100"
          )}
          style={isHolding ? { transitionDuration: `${END_TURN_HOLD_MS}ms` } : null}
          aria-hidden="true"
        >
          <span className="mobile-primary-turn-button__hold-glint absolute inset-y-0 right-0 w-8 blur-[10px]" />
        </span>
      ) : null}
      <span className="relative z-10 inline-flex items-center gap-ui-2">
        {isBusy && <span className="settlehex-ui-spinner" aria-hidden="true" />}
        {label}
      </span>
    </HeavyButton>
  );
}
