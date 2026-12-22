import { useEffect, useMemo, useState } from "react";
import { usePendingMove } from "../model/usePendingMove";
import { createBoardTaps, createCommandTapGuard, toggleBoardZoom } from "./taps";
import { readConfirmations, saveConfirmations } from "./confirmations";
import { getDuelInput } from "./mobileDuel";

function protectCommandHold(root) {
  // Preserve native clicks for single-tap actions. Suppress the iOS callout
  // on the optional hold gesture and disabled turn buttons.
  function handleTouch(event) {
    const command = event.target.closest(".mobile-primary-turn-button");
    if (event.cancelable && (command?.disabled || command?.hasAttribute("data-hold-to-confirm"))) {
      event.preventDefault();
    }
  }
  root.addEventListener("touchstart", handleTouch, { passive: false });
  return () => root.removeEventListener("touchstart", handleTouch);
}

export function getPlayedCardSlot(perspective) {
  const { clientWidth: w, clientHeight: h } = document.documentElement;
  const local = perspective === "local";
  if (w >= 480 && w > h) {
    return { centerX: local ? w - Math.max(190, w * 0.25) : 66, centerY: local ? 36 : h - 41, width: 40 };
  }
  return { centerX: local ? w - 39 : 39, centerY: 184, width: 52 };
}

// Keep tentative choices outside the rules state. A move, a lost connection
// or a switch to another seat invalidates the choice before the next paint.
export function useMobileDuel({
  enabled, presented, live, camera, buildPickup, setPlayerAction, setBuildPickup,
}) {
  const frame = enabled ? getDuelInput(presented, live) : null;
  const position = frame && JSON.stringify([
    frame.matchID, frame.playerID, frame._stateID, frame.ctx.turn, frame.ctx.activePlayers[frame.playerID],
  ]);
  const { isPending: pending, begin } = usePendingMove(position);
  const [selection, setSelection] = useState(null);
  const choice = position && selection?.position === position && selection.pickup === buildPickup
    ? selection : null;
  useEffect(() => {
    if (!selection || choice) return;
    // Retire a paid build when its position changes, never a newer pickup.
    if (selection.draft && buildPickup && buildPickup === selection.pickup) {
      setPlayerAction(null);
      setBuildPickup(null);
    }
    setSelection(null);
  }, [choice, selection, buildPickup, setPlayerAction, setBuildPickup]);

  const [settings, setSettings] = useState(readConfirmations);
  const confirmations = useMemo(() => ({
    ...settings,
    change(key, enabled) {
      const next = { ...settings, [key]: enabled };
      setSettings(next);
      saveConfirmations(next);
    },
  }), [settings]);
  const [guardCommand] = useState(createCommandTapGuard);
  const [taps] = useState(() =>
    createBoardTaps((x, y) => {
      // Start after the camera has handled touchend and the compatibility
      // mouse events. Its pan cleanup would otherwise cancel the zoom.
      const board = camera.current;
      requestAnimationFrame(() => {
        if (board && board === camera.current) {
          toggleBoardZoom(board, x, y, window.matchMedia("(prefers-reduced-motion: reduce)").matches);
        }
      });
    }),
  );
  useEffect(() => {
    if (!enabled) return;
    window.addEventListener("resize", taps.cancel);
    window.addEventListener("blur", taps.cancel);
    return () => {
      window.removeEventListener("resize", taps.cancel);
      window.removeEventListener("blur", taps.cancel);
      taps.cancel();
    };
  }, [enabled, taps]);

  if (!enabled) return null;
  return {
    input: frame, begin, pending, confirmations, taps,
    blocked: pending || Boolean(live?.isMultiplayer && live.isConnected === false) ||
      Boolean(live && live._stateID !== presented._stateID && !frame),
    draft: choice?.draft,
    card: choice?.card,
    setDraft(draft) { setSelection(draft ? { draft, position, pickup: buildPickup } : null); },
    selectCard(card) { setSelection(card ? { card, position, pickup: buildPickup } : null); },
    onClickCapture(event) {
      const button = event.target.closest(".mobile-primary-turn-button");
      if (!button || confirmations.holdToEndTurn) return;
      if (guardCommand(event, button.dataset.mobilePrimaryTurnButton === "endTurn")) {
        event.stopPropagation();
        event.preventDefault();
      }
    },
    gestures: {
      ref: protectCommandHold,
      onPointerDownCapture(event) {
        if (event.target.closest(".game-board-viewport")) taps.down(event);
        else taps.cancel();
        if (choice?.card && !event.target.closest("[data-card-choice]")) setSelection(null);
      },
      onPointerMoveCapture: taps.move,
      onPointerCancelCapture: taps.cancel,
      onPointerUp: event => taps.up(event),
      onKeyDown(event) {
        if (!pending && event.key === "Escape" && !event.defaultPrevented) {
          taps.cancel();
          setSelection(null);
        }
      },
    },
  };
}
