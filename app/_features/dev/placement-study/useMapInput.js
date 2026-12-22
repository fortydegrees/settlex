import { useCallback, useEffect, useRef, useState } from "react";
import { W, H, closestTarget, fit, home, toggleZoomAt, zoomAt } from "./map";

const doubleTapMs = 230;
const tapTolerance = 8;

function gesture(points) {
  const [a, b = a] = [...points.values()];
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, spread: Math.hypot(a.x - b.x, a.y - b.y) };
}

export function useMapInput({ view, setView, targets, origin, onChoose, state, inert }) {
  const surface = useRef(null);
  const fingers = useRef(new Map());
  const drag = useRef(null);
  const tap = useRef(null);
  const [pressed, setPressed] = useState(null);
  const [glide, setGlide] = useState(false);
  const [frame, setFrame] = useState({ width: 0, height: 0 });
  const { width, height } = frame;
  const scale = fit(width, height) * view.zoom;
  const left = width / 2 + view.x - W * scale / 2;
  const top = height / 2 + view.y - H * scale / 2;

  const clear = useCallback(() => {
    fingers.current.clear();
    drag.current = null;
    clearTimeout(tap.current?.timeout);
    tap.current = null;
    setPressed(null);
  }, []);

  // A turn change, menu, or keyboard command supersedes a pending board tap.
  useEffect(() => { clear(); }, [state, inert, clear]);
  useEffect(() => {
    const outside = event => { if (!surface.current?.contains(event.target)) clear(); };
    let fitted;
    const observer = new ResizeObserver(([{ contentRect: rect }]) => {
      setFrame({ width: rect.width, height: rect.height });
      // The dock can settle by a fraction of a pixel after rotation. Keep
      // the camera and new taps intact within the same tolerance as a drag.
      if (fitted && Math.hypot(rect.width - fitted.width, rect.height - fitted.height) < tapTolerance) return;
      fitted = rect;
      clear();
      setGlide(false);
      setView(home);
    });
    observer.observe(surface.current);
    window.addEventListener("blur", clear);
    window.addEventListener("pointerdown", outside, true);
    window.addEventListener("keydown", clear);
    return () => {
      observer.disconnect();
      clearTimeout(tap.current?.timeout);
      window.removeEventListener("blur", clear);
      window.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("keydown", clear);
    };
  }, [setView, clear]);

  function point(event) {
    const rect = surface.current.getBoundingClientRect();
    return { x: event.clientX - rect.left - width / 2, y: event.clientY - rect.top - height / 2 };
  }
  function targetAt(p) {
    if (!scale) return;
    const local = { x: W / 2 + (p.x - view.x) / scale, y: H / 2 + (p.y - view.y) / scale };
    return closestTarget(targets, local, scale, origin);
  }
  function down(event) {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const active = fingers.current;
    const p = point(event), last = tap.current;
    clearTimeout(last?.timeout);
    tap.current = null;
    const double = last && last.type === event.pointerType && Math.hypot(last.x - p.x, last.y - p.y) < 18;
    active.set(event.pointerId, p);
    setPressed(active.size === 1 && !double ? targetAt(p) : null);
    drag.current = { start: gesture(active), view, moved: active.size > 1, double };
  }
  function move(event) {
    const active = fingers.current, motion = drag.current;
    if (!motion || !active.has(event.pointerId)) return;
    active.set(event.pointerId, point(event));
    const now = gesture(active), from = motion.start;
    if (!motion.moved && Math.hypot(now.x - from.x, now.y - from.y) < tapTolerance) return;
    motion.moved = true;
    setPressed(null);
    setGlide(false);
    const factor = from.spread > 1 ? now.spread / from.spread : 1;
    setView(zoomAt(motion.view, from, now, motion.view.zoom * factor, width, height));
  }
  function end(event) {
    const active = fingers.current, motion = drag.current;
    if (!active.delete(event.pointerId) || !motion) return;
    drag.current = active.size ? { start: gesture(active), view, moved: true } : null;
    setPressed(null);
    if (event.type !== "pointerup" || motion.moved || active.size || !scale) return;
    const p = point(event);
    if (Math.hypot(p.x - motion.start.x, p.y - motion.start.y) >= tapTolerance) return;
    if (motion.double) {
      setGlide(true);
      setView(toggleZoomAt(view, p, width, height));
      return;
    }
    // Show contact immediately, but even Instant must wait for the second
    // tap window before a single tap can spend a piece.
    const id = targetAt(p);
    setPressed(id);
    const timeout = setTimeout(() => {
      tap.current = null;
      setPressed(null);
      if (id != null) onChoose(id);
    }, doubleTapMs);
    tap.current = { ...p, type: event.pointerType, timeout };
  }

  return {
    width, height, left, top, scale, pressed, glide,
    handlers: { ref: surface, onPointerDown: down, onPointerMove: move, onPointerUp: end,
      onPointerCancel: end, onLostPointerCapture: end }
  };
}
