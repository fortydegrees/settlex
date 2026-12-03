// The sandbox changes only the tile emphasis and blocked cue. The normal roll
// move, card runner, audio manager, HUD targets and log release all stay live.
export function createProductionPreview(getRoot) {
  let timer;
  let generation = 0;
  let unsubscribe;
  const animations = new Set();

  function cancel() {
    generation++;
    clearTimeout(timer);
    unsubscribe?.();
    for (const animation of animations) animation.cancel();
    animations.clear();
  }

  function animateToken(tileId, keyframes, duration) {
    const token = getRoot()?.querySelector(`[data-board-tile="${tileId}"] [data-number-token]`);
    if (!token || document.hidden) return;
    const animation = token.animate(keyframes, { duration, easing: "ease-out" });
    animations.add(animation);
    animation.onfinish = () => animations.delete(animation);
  }

  function present({ payload, bus, releaseRows }) {
    cancel();
    const roll = generation;
    const paying = new Set(payload.cards.map(card => card.tileId));
    const blocked = payload.blockedTileIds ?? [];
    unsubscribe = bus.on("cue", ({ payload: cue }) => {
      if (cue.name !== "resource:pop:start") return;
      unsubscribe();
      for (const id of paying) {
        animateToken(id, [
          { boxShadow: "0 0 0 transparent" },
          { background: "#fff1ae", boxShadow: "0 0 14px 4px #ffda7dcc", offset: 0.25 },
          { boxShadow: "0 0 0 transparent" }
        ], 520);
      }
    });
    bus.emit({ type: "resource:distribution", payload, onComplete() {
      releaseRows?.();
      if (roll !== generation || !blocked.length || document.hidden) return;
      const showBlocked = () => {
        if (roll !== generation || document.hidden) return;
        for (const id of blocked) {
          animateToken(id, [
            { filter: "brightness(1)" },
            { filter: "brightness(.48) saturate(.25)", offset: 0.24 },
            { filter: "brightness(.48) saturate(.25)", offset: 0.62 },
            { filter: "brightness(1)" }
          ], 480);
        }
        bus.emit({ type: "cue", payload: { name: "resource:blocked" } });
      };
      if (paying.size) timer = setTimeout(showBlocked, 300);
      else showBlocked();
    } });
  }
  return { cancel, present };
}
