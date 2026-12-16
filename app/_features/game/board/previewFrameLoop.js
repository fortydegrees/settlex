// step returns true while the spring or its handoff still needs frames.
// A pointer sample can supply the start time of the first step after rest.
export function createPreviewFrameLoop(step) {
  let frame = null;
  let previous = null;

  function advance(time) {
    const moving = step(time, previous ?? time);
    previous = moving ? time : null;
    frame = moving ? requestAnimationFrame(advance) : null;
  }

  return {
    wake(start = null) {
      if (frame != null) return;
      previous = start;
      frame = requestAnimationFrame(advance);
    },
    stop() {
      if (frame != null) cancelAnimationFrame(frame);
      frame = null;
    }
  };
}
