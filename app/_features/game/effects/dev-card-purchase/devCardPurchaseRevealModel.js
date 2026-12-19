// The reveal chime (devcard-reveal.mp3) opens with a short rising swish; its
// chord starts this many seconds into the file, and should land as the card's
// face comes into view.
export const DEV_CARD_REVEAL_CHIME_LEAD = 0.22;

// The dock started its press when the move was sent. If the result arrived
// after the handoff, launch straight away without skipping any of the reveal.
const ACTOR_HANDOFF_LEAD_MS = 128;
export function getDevCardRevealDelayMs({ startedAtMs, launchDelayMs, confirmedAtMs }, nowMs) {
  const elapsedMs = startedAtMs == null ? 0 : Math.max(0, nowMs - startedAtMs);
  const paymentRemaining = confirmedAtMs == null ? 0 : 260 - Math.max(0, nowMs - confirmedAtMs);
  return Math.max(0, paymentRemaining, (launchDelayMs ?? 0) - ACTOR_HANDOFF_LEAD_MS - elapsedMs);
}

// The turn is symmetric. Both variants first show the face after 90 degrees.
export const DEV_CARD_FLIP_EASE = "sine.inOut";
export function getDevCardFaceShowsAfter({ durations }) {
  return durations.flip / 2;
}

export function getDevCardRevealDurations(reducedMotion = false) {
  if (reducedMotion) {
    // Hold the back still for the lead-in, then show the face on the chord.
    return {
      releasePop: 0,
      travelToCenter: 0,
      holdAfterTravel: 0,
      backReveal: 0,
      holdAfterBackReveal: DEV_CARD_REVEAL_CHIME_LEAD,
      flip: 0,
      holdOnFace: 0.75,
      travelToHand: 0,
    };
  }

  return {
    releasePop: 0.16,
    travelToCenter: 0.42,
    holdAfterTravel: 0.15,
    backReveal: 0.22,
    holdAfterBackReveal: 0.34,
    flip: 0.40,
    holdOnFace: 0.68,
    travelToHand: 0.46,
  };
}

export function getVisibleDevCardsDuringReveal({
  pendingReveal = null,
  activeReveal = null,
  playerId = null,
  playerDevCards = [],
} = {}) {
  if (playerId == null) return [...playerDevCards];

  if (activeReveal?.beforeCards && String(activeReveal.playerId) === String(playerId)) {
    return [...activeReveal.beforeCards];
  }

  if (pendingReveal && String(pendingReveal.playerId) === String(playerId)) {
    return [...(pendingReveal.beforeCards ?? [])];
  }

  return [...playerDevCards];
}
