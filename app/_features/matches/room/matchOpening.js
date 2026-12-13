import { readStoredMute } from "../../../../lib/client/audio";
import { GAME_START_MAX_AGE_MS, markGameStartTransition } from "../../game/effects/gameStartTransition";

export async function prepareOpeningSound() {
  try {
    if (readStoredMute()) return;
    const { primeGameStartSound } = await import("../../game/effects/AudioManager");
    primeGameStartSound();
  } catch {
    // A missing sound must never delay a game.
  }
}

export function queueMatchOpening(opening, matchID, scene, from = "/") {
  if (!markGameStartTransition({ matchID }) || !opening || document.hidden ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  opening.begin(matchID, scene, from);
}

// Navigation and readyUp proceed immediately. Only the picture and its cue
// wait for the later of the inward wave and the first live board.
export const DEPARTURE_MS = 520;

export function createMatchOpening(render) {
  let current = null;
  function finish(reveal = false) {
    if (!current) return;
    const { timer, show, dismissing } = current;
    current = null;
    clearTimeout(timer);
    if (!dismissing) render(null);
    show?.(reveal);
  }

  function cancel() {
    if (current) current.show = null;
    finish();
  }

  function dismiss() {
    current.dismissing = true;
    render(null);
  }

  return {
    begin(matchID, scene, from = "/") {
      cancel();
      current = {
        matchID, from, entered: false, earliest: performance.now() + DEPARTURE_MS,
        // A slow route load still has the previous page underneath.
        timer: setTimeout(cancel, GAME_START_MAX_AGE_MS),
      };
      render(scene);
    },
    enter(matchID) {
      if (current?.matchID !== matchID) return;
      const entry = current;
      entry.entered = true;
      // Once the shell is mounted it can handle a stalled socket itself.
      clearTimeout(entry.timer);
      entry.timer = setTimeout(cancel, 10_000);
      return () => { if (current === entry) cancel(); };
    },
    route(path) {
      if (!current) return;
      if (path !== (current.entered ? `/g/${current.matchID}` : current.from)) cancel();
    },
    ready(matchID, show) {
      if (current?.matchID !== matchID) return show(false);
      clearTimeout(current.timer);
      current.show = show;
      const remaining = current.earliest - performance.now();
      if (remaining <= 0) dismiss();
      else current.timer = setTimeout(dismiss, remaining);
    },
    // Start both effects in the commit that actually uncovers the live board.
    presented() {
      if (current?.dismissing) finish(true);
    },
    skip(matchID) {
      if (matchID == null || current?.matchID === matchID) finish();
    },
    cancel,
  };
}
