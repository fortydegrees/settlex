import { isDocumentHidden } from "../../../../lib/client/visibility";

// The B in the opening motif lands as the farthest pair starts to lift.
const SPREAD_MS = 252;

function centre(piece) {
  const { left, top, width, height } = piece.getBoundingClientRect();
  return [left + width / 2, top + height / 2];
}

function liftPieces(pieces, origin) {
  // Every opening road touches exactly one settlement. Use that junction
  // for both delays, so the road stays attached as the wave passes.
  const nodes = new Map(pieces.filter(p => p.dataset.boardPiece.startsWith("node:"))
    .map(piece => [piece.dataset.boardPiece.slice(5), piece]));
  const anchors = pieces.map(piece => {
    const [a, b] = piece.dataset.boardPiece.slice(5).split(",");
    return nodes.get(a) ?? nodes.get(b) ?? piece;
  });
  const [x, y] = centre(anchors[pieces.indexOf(origin)]);
  const distances = anchors.map(anchor => {
    const [cx, cy] = centre(anchor);
    return Math.hypot(cx - x, cy - y);
  });
  const span = Math.max(1, ...distances);
  // Animate individual transforms. The road's rotation and board position
  // stay intact and the pieces travel with the camera.
  return pieces.map((piece, i) => {
    const road = piece.dataset.boardPiece.startsWith("road:");
    const rest = { translate: "0 0", scale: "1", filter: "brightness(1) drop-shadow(0 0 0 transparent)" };
    return piece.animate([
      { ...rest, easing: "cubic-bezier(.18,.75,.33,1)" },
      {
        // Roads are .2 tile high and houses .8. Both rise .12 tile.
        translate: road ? "0 -60%" : "0 -15%",
        scale: road ? "1" : "1.10",
        filter: "brightness(1.27) drop-shadow(0 2px 3px rgba(255,255,255,.9))",
        offset: 0.36, easing: "cubic-bezier(.46,0,.68,.72)"
      },
      { ...rest, scale: road ? "1" : "1.035 .965", offset: 0.79, easing: "ease-out" },
      rest,
    ], {
      duration: 380,
      delay: SPREAD_MS * distances[i] / span,
    });
  });
}

// The placement event says where the move began. Its authoritative result
// says whether it ended setup. Opening a board already in main has no event.
export function createPlacementTransition({ boardRef, emitCue }) {
  let transition;
  return {
    onPlace(payload, props) {
      if (transition || payload.pieceType !== "road" || !payload.initialPlacement ||
          props?.ctx?.phase !== "main" || props.ctx.gameover || props.G?.core?.gameOver ||
          props.G?.core?.turn?.hasRolled || isDocumentHidden()) return;
      const controller = new AbortController();
      const { signal } = controller;
      transition = controller;
      const stop = () => controller.abort();
      document.addEventListener("visibilitychange", stop, { signal });

      // The handoff calls this once, after removing the moving road and
      // mounting its replacement. The dice can take priority at any time.
      return () => {
        if (signal.aborted || isDocumentHidden()) return;
        emitCue("placement:complete");
        const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
        if (motion.matches || !boardRef?.current) return stop();
        const pieces = Array.from(boardRef.current.querySelectorAll("[data-board-piece]"));
        const origin = pieces.find(el => el.dataset.boardPiece === `road:${payload.id}`);
        if (!origin?.animate) return stop();
        const lifts = liftPieces(pieces, origin);
        motion.addEventListener("change", stop, { signal });
        signal.addEventListener("abort", () => lifts.forEach(lift => lift.cancel()), { once: true });
        Promise.allSettled(lifts.map(lift => lift.finished)).then(stop);
      };
    },
    cancel() { transition?.abort(); },
    reset() {
      transition?.abort();
      transition = null;
    },
  };
}
