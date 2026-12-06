// Speeds are screen pixels per millisecond, independent of board zoom.
const DRAG_TIME_MS = 205;
const REBOUND = 0.56;
const REST_SPEED = 0.025;
const SAMPLE_WINDOW_MS = 80;

function sample(event) {
  const point = event.touches?.[0] ?? event.changedTouches?.[0] ?? event;
  return { x: point.clientX, y: point.clientY, time: event.timeStamp };
}

function releaseVelocity(samples, end) {
  const last = samples.at(-1);
  if (samples.length < 2 || end.time - last.time >= SAMPLE_WINDOW_MS) return null;

  // Interpolate at the window boundary. With sparse touch events the last
  // move and the lift can be at the same position, even during a clean flick.
  const cutoff = end.time - SAMPLE_WINDOW_MS;
  while (samples.length > 1 && samples[1].time <= cutoff) samples.shift();
  const [first, second] = samples;
  const start = Math.max(cutoff, first.time);
  const duration = end.time - start;
  if (duration <= 0) return null;
  let { x, y } = first;
  if (second && start > first.time) {
    const fraction = (start - first.time) / (second.time - first.time);
    x += fraction * (second.x - x);
    y += fraction * (second.y - y);
  }
  const vx = (end.x - x) / duration;
  const vy = (end.y - y) / duration;
  const speed = Math.hypot(vx, vy);
  if (speed < REST_SPEED) return null;
  const cap = Math.min(1, 4.5 / speed);
  return { vx: vx * cap, vy: vy * cap };
}

function coastBounds({ state, instance }) {
  const shore = instance.contentComponent.querySelector("[data-board-coastline]");
  const bounds = { ...instance.bounds };
  if (!shore) return bounds;
  const box = shore.getBoundingClientRect();
  const view = instance.wrapperComponent.getBoundingClientRect();
  // When the island fills an axis, keep that axis's normal zoomed pan range.
  // Include the current pose so grabbing after a zoom never snaps the camera.
  if (box.right - box.left < view.right - view.left) {
    bounds.minPositionX = state.positionX + Math.min(0, view.left - box.left);
    bounds.maxPositionX = state.positionX + Math.max(0, view.right - box.right);
  }
  if (box.bottom - box.top < view.bottom - view.top) {
    bounds.minPositionY = state.positionY + Math.min(0, view.top - box.top);
    bounds.maxPositionY = state.positionY + Math.max(0, view.bottom - box.bottom);
  }
  return bounds;
}

function stepAxis(position, speed, travel, min, max) {
  const next = position + speed * travel;
  // Reflect just the component normal to the wall. Carry the distance
  // remaining after impact into the same frame, including at low refresh rates.
  if (next > max) return [Math.max(min, max - (next - max) * REBOUND), -speed * REBOUND];
  if (next < min) return [Math.min(max, min + (min - next) * REBOUND), -speed * REBOUND];
  return [next, speed];
}

export function createBoardMomentum({ boardRef, effectLayerRef }) {
  let frame = null;
  let samples = [];
  let drag = null;

  function cancel() {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    samples = [];
    drag = null;
  }

  function start(ref, event) {
    cancel();
    const point = sample(event);
    const bounds = coastBounds(ref);
    drag = {
      bounds,
      offsetX: ref.state.positionX - point.x,
      offsetY: ref.state.positionY - point.y
    };
    // RZPP calculates fresh bounds just before this callback. Let its own drag
    // and our release meet the same wall, with one geometry read per gesture.
    ref.instance.bounds = bounds;
    samples.push(point);
  }

  function move(ref, event) {
    if (!drag) return;
    const point = sample(event);
    const { bounds, offsetX, offsetY } = drag;
    if (ref.instance.bounds !== bounds) {
      // A live game update can reset the library's pan limits mid-gesture.
      // Reuse the measured shoreline and correct this move before paint.
      ref.instance.bounds = bounds;
      const x = Math.max(bounds.minPositionX, Math.min(bounds.maxPositionX, point.x + offsetX));
      const y = Math.max(bounds.minPositionY, Math.min(bounds.maxPositionY, point.y + offsetY));
      if (x !== ref.state.positionX || y !== ref.state.positionY) ref.setTransform(x, y, ref.state.scale, 0);
    }
    samples.push(point);
    // Keep the last point preceding the window to support sparse move events.
    while (samples.length > 2 && point.time - samples[1].time > SAMPLE_WINDOW_MS) samples.shift();
  }

  function release(ref, event) {
    const walls = drag?.bounds;
    const history = samples;
    cancel();
    if (!walls || document.hidden || event.touches?.length ||
        (event.type !== "mouseup" && event.type !== "touchend") ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const end = sample(event);
    const velocity = releaseVelocity(history, end);
    if (!velocity) return;
    let { vx, vy } = velocity;

    // Screen-space actors snapshot their board anchors when they mount. Yield
    // before the next transform and keep the game's own timelines in control.
    // childElementCount requires no layout or observers, even during a flight.
    const needsStableBoard = () =>
      effectLayerRef.current?.childElementCount > 0 || boardRef.current?.dataset.placementPreview === "active";
    if (needsStableBoard()) return;
    let previous = null;
    const scale = ref.state.scale;
    function tick(now) {
      frame = null;
      if (needsStableBoard() || scale !== ref.state.scale) return;
      const elapsed = previous === null ? Math.min(32, Math.max(0, now - end.time)) : now - previous;
      previous = now;
      if (elapsed > 100) return;
      const decay = Math.exp(-elapsed / DRAG_TIME_MS);
      const travel = DRAG_TIME_MS * (1 - decay);
      const [x, reflectedX] = stepAxis(ref.state.positionX, vx, travel, walls.minPositionX, walls.maxPositionX);
      const [y, reflectedY] = stepAxis(ref.state.positionY, vy, travel, walls.minPositionY, walls.maxPositionY);
      ref.setTransform(x, y, scale, 0);
      vx = reflectedX * decay;
      vy = reflectedY * decay;
      if (Math.hypot(vx, vy) >= REST_SPEED) frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
  }

  return {
    transformProps: {
      panning: { velocityDisabled: true },
      alignmentAnimation: { disabled: true },
      onPanningStart: start,
      onPanning: move,
      onPanningStop: release,
      onPinchingStart: cancel,
      onWheelStart: cancel,
      onZoomStart: cancel
    },
    attach() {
      const controller = new AbortController();
      const options = { capture: true, passive: true, signal: controller.signal };
      for (const name of ["pointerdown", "touchcancel", "pointercancel", "blur", "resize"]) {
        window.addEventListener(name, cancel, options);
      }
      document.addEventListener("visibilitychange", cancel, options);
      window.matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", cancel, options);
      return () => { controller.abort(); cancel(); };
    }
  };
}
