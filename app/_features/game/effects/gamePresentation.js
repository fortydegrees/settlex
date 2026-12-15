import { gsap } from "gsap";
import { isDocumentHidden } from "../../../../lib/client/visibility";

export function bindGameFeedback(audio, haptics) {
  const controller = new AbortController();
  const options = { capture: true, signal: controller.signal };
  window.addEventListener("pointerdown", haptics.unlock, { ...options, once: true });
  // A touch may only permit playback on click. Keep listening in case
  // the browser suspends the context again after the first gesture.
  for (const event of ["pointerdown", "click", "keydown"]) {
    window.addEventListener(event, audio.unlock, options);
  }
  document.addEventListener("visibilitychange", () => {
    if (!isDocumentHidden()) audio.resume();
  }, { signal: controller.signal });
  return () => controller.abort();
}

// Own only the live game's timelines and deferred paint work. Home-demo timing
// and unrelated GSAP animations never enter this scope.
export function createGamePresentation({
  isHidden = isDocumentHidden,
  emitCue,
  requestFrame = (callback) => window.requestAnimationFrame(callback),
  cancelFrame = (id) => window.cancelAnimationFrame(id)
} = {}) {
  const animations = new Set();
  const frames = new Map();
  let finishing = false;
  let silent = false;

  const run = (callback) => {
    for (const animation of animations) {
      if (animation.totalProgress() === 1) animations.delete(animation);
    }
    const context = gsap.context(callback);
    for (let animation of context.getTweens()) {
      while (animation.parent && animation.parent !== gsap.globalTimeline) {
        animation = animation.parent;
      }
      if (animation.totalProgress() < 1) animations.add(animation);
    }
    context.clear();
    if (isHidden() && !finishing) finish();
  };

  const finish = ({ silent: skipCues = false } = {}) => {
    if (finishing) return;
    finishing = true;
    silent = skipCues;
    try {
      // These callbacks may create timelines (robber, awards, card transfers).
      for (const [id, callback] of frames) {
        cancelFrame(id);
        frames.delete(id);
        if (!silent) run(callback);
      }
      for (const animation of animations) animation.totalProgress(1);
      animations.clear();
    } finally {
      finishing = false;
      silent = false;
    }
  };

  const afterPaint = (callback) => {
    if (isHidden()) return run(callback);
    const id = requestFrame(() => {
      frames.delete(id);
      run(callback);
    });
    frames.set(id, callback);
  };

  return {
    run,
    // Follow-up beats share normal timeline cancellation and silent resume.
    after(seconds, callback) {
      if (silent) return;
      if (finishing || isHidden() || seconds <= 0) return callback();
      run(() => {
        gsap.to({}, { duration: seconds, onComplete: () => { if (!silent) callback(); } });
      });
    },
    emitCue: (...args) => { if (!silent) emitCue?.(...args); },
    afterPaint,
    finish,
    destroy() {
      for (const id of frames.keys()) cancelFrame(id);
      frames.clear();
      for (const animation of animations) animation.kill();
      animations.clear();
    }
  };
}

export function syncGameVisibility({ hidden, queue, presentation }) {
  presentation.finish({ silent: !hidden });
  if (hidden) {
    // Deliver gameplay cues now, then advance the held board props. The live
    // presentation scope finishes unseen visuals with their normal cleanup.
    queue.flush();
  } else {
    // A browser may have suspended JS entirely. Never replay that old queue.
    queue.clear();
  }
}
