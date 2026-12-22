// CSS viewport size already includes OS and browser scaling. Fit the HUD
// to a 1080p table. Extra-wide windows must still have the height to spare.
export function duelHudScale({ width, height }, mode) {
  // Keep the same proportions as the Air on taller tablets. Allow for
  // both hands and the ports before enlarging any of the controls.
  if (mode === "tablet") return Math.max(1, Math.min(1.2, width / 840, height / 1120));
  return Math.max(1, Math.min(2.5, width / 1920, height / 1080));
}

// Allow a card-width of drift from centre. Budget for the regular turn
// controls even on tablets, so making the controls smaller cannot cause a
// folded hand to spring open again at the next narrower breakpoint.
export function needsFan({ width, turn, base, gap, groups, bay, cardWidth = 46 }) {
  if (groups < 2 || !width || !bay) return false;
  // Keep pairs directly playable until the two grid gaps and turn controls
  // leave too little room even with the hand all the way to the left.
  if (groups === 2) return base + bay + turn + 2 * gap > width;
  const centred = width - 2 * (Math.max(turn, 264) + gap);
  return base + bay > centred + 2 * cardWidth;
}
