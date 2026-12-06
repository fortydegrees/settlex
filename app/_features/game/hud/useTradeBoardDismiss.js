import { useEffect, useRef } from "react";

export function useTradeBoardDismiss(enabled, close, positionRef) {
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    if (!enabled) return;
    const screen = positionRef.current?.closest(".settlehex-game-screen");
    if (!screen) return;
    const isBoard = target => screen.contains(target) && target?.closest?.(".react-transform-wrapper, .react-transform-component");
    let tap = null;
    const down = event => {
      if (!event.isPrimary || event.button !== 0 || !isBoard(event.target)) { tap = null; return; }
      tap = { id: event.pointerId, x: event.clientX, y: event.clientY };
    };
    const move = event => {
      if (tap && (event.pointerId !== tap.id || Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > 5)) tap = null;
    };
    const cancel = () => { tap = null; };
    const click = event => {
      if (!tap || !isBoard(event.target)) return;
      tap = null;
      event.preventDefault();
      event.stopPropagation();
      closeRef.current();
    };
    const handlers = { pointerdown: down, pointermove: move, pointerup: move, pointercancel: cancel, wheel: cancel, click };
    Object.entries(handlers).forEach(([type, listener]) => window.addEventListener(type, listener, true));
    return () => Object.entries(handlers).forEach(([type, listener]) => window.removeEventListener(type, listener, true));
  }, [enabled, positionRef]);
}
