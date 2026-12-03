// The engine emits robberMove and robberSteal together. Anyone watching the
// robber hop should see the stolen card leave only after the robber lands, so
// "the robber landed on me" sounds before "my card went". The mover's robber is
// already at rest when they drop it, so their steal plays straight away.

// The card's woosh fires ~0.12 s into its transfer, after a paint frame, so
// this puts it ~0.3 s after the landing thud (measured in /dev/sandbox), the
// gap auditioned as option A (2026-12-02).
export const STEAL_AFTER_LANDING_MS = 150;
// If the landing never reports (an interrupted hop), the steal still plays.
export const LANDING_WAIT_LIMIT_MS = 2500;

export function createRobberStealGate({
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (id) => clearTimeout(id)
} = {}) {
  let pending = null;

  const release = () => {
    if (!pending) return;
    const { waiters, limitTimer } = pending;
    pending = null;
    clearTimer(limitTimer);
    waiters.forEach((run) => setTimer(run, STEAL_AFTER_LANDING_MS));
  };

  return {
    // A robber hop has started for this viewer.
    arm() {
      release();
      pending = { waiters: [], limitTimer: setTimer(release, LANDING_WAIT_LIMIT_MS) };
    },
    // The robber has landed (or the hop was skipped for this viewer).
    land: release,
    // Run the steal now, or just after the pending landing.
    afterLanding(run) {
      if (!pending) {
        run();
        return;
      }
      pending.waiters.push(run);
    }
  };
}
