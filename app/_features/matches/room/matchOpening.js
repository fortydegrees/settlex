import { readStoredMute } from "../../../../lib/client/audio";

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
  if (!opening || !matchID) return;
  const skipMotion = document.hidden || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  opening.begin(matchID, skipMotion ? null : scene, from);
}

// Navigation and readyUp proceed immediately. Only the picture and its cue
// wait for the later of the inward wave and the first live board.
export const DEPARTURE_MS = 520;
const MAX_AGE_MS = 60_000;

export function createMatchOpening(render) {
  let current = null;

  function hide() {
    if (!current?.visible) return;
    current.visible = false;
    render(null);
  }

  function cancel() {
    if (!current) return;
    clearTimeout(current.timer);
    clearTimeout(current.stallTimer);
    hide();
    current = null;
  }

  function finish(reveal) {
    const { show } = current;
    cancel();
    show(reveal);
  }

  // Skipping motion leaves the jingle pending until the live board is ready.
  function skip(matchID) {
    if (!current || (matchID != null && current.matchID !== matchID)) return;
    if (current.show) finish(false);
    else hide();
  }

  return {
    begin(matchID, scene, from = "/") {
      cancel();
      const now = performance.now();
      current = {
        matchID, from, entered: false, visible: Boolean(scene),
        earliest: now + DEPARTURE_MS, expires: now + MAX_AGE_MS,
        timer: setTimeout(cancel, MAX_AGE_MS),
      };
      if (scene) render(scene);
    },
    enter(matchID) {
      if (current?.matchID !== matchID) return;
      const entry = current;
      entry.entered = true;
      // Once the shell is mounted it can handle a stalled socket itself.
      if (entry.visible) entry.stallTimer = setTimeout(skip, 10_000);
      return () => { if (current === entry) cancel(); };
    },
    route(path) {
      if (!current) return;
      if (path !== (current.entered ? `/g/${current.matchID}` : current.from)) cancel();
    },
    ready(matchID, show, onStart) {
      if (!current || current.matchID !== matchID || current.show) return false;
      const now = performance.now();
      // A suspended tab can resume before its timeout has run.
      if (now >= current.expires) {
        cancel();
        return false;
      }
      clearTimeout(current.stallTimer);
      clearTimeout(current.timer);
      current.show = show;
      onStart?.();
      if (!current.visible) finish(false);
      else if (now >= current.earliest) hide();
      else current.timer = setTimeout(hide, current.earliest - now);
      return true;
    },
    // Start both effects in the commit that actually uncovers the live board.
    presented() {
      if (current?.show && !current.visible) finish(true);
    },
    skip,
    cancel,
  };
}
