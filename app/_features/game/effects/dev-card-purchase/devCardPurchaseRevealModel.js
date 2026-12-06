// The reveal chime (devcard-reveal.mp3) opens with a short rising swish; its
// chord starts this many seconds into the file, and should land as the card's
// face comes into view.
export const DEV_CARD_REVEAL_CHIME_LEAD = 0.22;

// GSAP's back.out(overshoot), so the face time can be found without a DOM.
const backOut = (t, overshoot) => {
  const u = t - 1;
  return 1 + (overshoot + 1) * u ** 3 + overshoot * u ** 2;
};
export const DEV_CARD_3D_FLIP_OVERSHOOT = 1.15;

// Seconds after the flip starts at which the face first shows. The midpoint
// flip swaps the face in at its halfway point; the 3D flip shows the face once
// the card passes edge-on (90 of its 180 degrees), which the overshooting ease
// reaches early.
export function getDevCardFaceShowsAfter({ durations, flipVariant = "3d" }) {
  if (flipVariant === "midpoint") return durations.flip / 2;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 30; i += 1) {
    const mid = (lo + hi) / 2;
    if (backOut(mid, DEV_CARD_3D_FLIP_OVERSHOOT) < 0.5) lo = mid;
    else hi = mid;
  }
  return durations.flip * hi;
}

export function getDevCardRevealDurations(reducedMotion = false) {
  if (reducedMotion) {
    return {
      releasePop: 0.1,
      travelToCenter: 0.28,
      holdAfterTravel: 0.14,
      backReveal: 0.16,
      holdAfterBackReveal: 0.08,
      flip: 0.24,
      holdOnFace: 0.2,
      travelToHand: 0.34,
    };
  }

  return {
    releasePop: 0.16,
    travelToCenter: 0.58,
    holdAfterTravel: 0.08,
    backReveal: 0.28,
    holdAfterBackReveal: 0.1,
    flip: 0.42,
    holdOnFace: 0.5,
    travelToHand: 0.6,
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
