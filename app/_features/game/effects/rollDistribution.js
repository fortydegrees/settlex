// Wait for the last paying card to land. If nothing pays, the dice are
// the only thing to wait for. Neither wait holds the log or the next move.
const BLOCK_AFTER_PAYOUT_SECONDS = 0.3;

export function createRollDistribution({ bus, presentation }) {
  let roll;
  return {
    beginRoll(durationMs) {
      roll = { durationMs };
    },
    present(payload, releaseRows) {
      const current = roll;
      const blocked = payload?.blockedTileIds;
      bus.emit({
        type: "resource:distribution",
        payload,
        onComplete() {
          releaseRows?.();
          if (!blocked?.length || roll !== current) return;
          const delay = payload.cards?.length
            ? BLOCK_AFTER_PAYOUT_SECONDS
            : (current?.durationMs ?? 0) / 1000;
          presentation.after(delay, () => {
            if (roll !== current) return;
            bus.emit({ type: "resource:blocked", payload: blocked });
            bus.emit({ type: "cue", payload: { name: "resource:blocked" } });
          });
        }
      });
    }
  };
}
