import confetti from "canvas-confetti";
import "./gameFinishTransition.css";

const FINAL_MOVE_PAUSE_MS = 500;
const SPREAD_MS = 240;
// The final chime in game-win.mp3, measured from the start of playback.
const CHIME_MS = 1180;
const SHINE_LEAD_MS = 340;
const REVEAL_AFTER_CHIME_MS = 560;
const CONFETTI_FALL_MS = 1100;

// The card or award landing normally releases the finish. A suspended tab
// or a stalled reveal must still leave the player able to reach Results.
export function watchWinningCard(release) {
  if (document.hidden) {
    release();
    return;
  }
  const timeout = setTimeout(interrupt, 5500);
  document.addEventListener("visibilitychange", interrupt);
  function cancel() {
    clearTimeout(timeout);
    document.removeEventListener("visibilitychange", interrupt);
  }
  function interrupt() {
    cancel();
    release();
  }
  return cancel;
}

export function createFinishCue({ bus, isWinner }) {
  const cue = {
    name: isWinner ? "game:win" : "game:lose",
    isWinner,
    startedAt: null,
    play() {
      if (cue.startedAt !== null) return;
      // Muted games keep the same beat. A late decode corrects the clock.
      cue.startedAt = performance.now();
      bus.emit({ type: "cue", payload: {
        name: cue.name,
        onPlaybackStart: elapsed => { cue.startedAt = performance.now() - elapsed; },
      } });
    },
  };
  return cue;
}

// An award can be logged between the decisive build and game:over. For a
// card win or a forfeit, let the wave start in the middle of the board.
function winningBuild(gameLog, winnerId, reason) {
  if (reason !== "victoryPoints") return null;
  const move = gameLog?.findLast(row => row.type !== "game:over" && !row.type?.startsWith("award:"));
  if (!move?.data || String(move.actorId) !== String(winnerId)) return null;
  if (move.type === "build:road") return `road:${move.data.edgeId}`;
  if (move.type === "build:settlement" || move.type === "build:city") return `node:${move.data.nodeId}`;
  return null;
}

export function playGameFinishTransition({ bus, winnerId, reason, gameLog, afterCard = false, onComplete }) {
  const origin = winningBuild(gameLog, winnerId, reason);
  const pauseMs = origin || afterCard ? FINAL_MOVE_PAUSE_MS : 0;
  const controller = new AbortController();
  const { signal } = controller;
  let revealed = false;
  const reveal = () => {
    if (signal.aborted || revealed) return;
    revealed = true;
    clearTimeout(fallback);
    onComplete();
  };
  const finish = () => {
    reveal();
    controller.abort();
  };
  // A missing presentation layer or a suspended animation must never
  // prevent the player from reaching their result.
  const fallback = setTimeout(finish, 2500 + pauseMs);
  signal.addEventListener("abort", () => clearTimeout(fallback));
  bus.emit({
    type: "game:finish",
    payload: { winnerId, origin, pauseMs },
    signal,
    onReveal: reveal,
    onComplete: finish,
  });
  return () => controller.abort();
}

function centre(element) {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { x: left + width / 2, y: top + height / 2 };
}

function winnerAvatar(board, winnerId) {
  const screen = board.closest?.(".settlehex-game-screen");
  return Array.from(screen?.querySelectorAll("[data-seat-avatar]") ?? []).find(avatar => {
    if (avatar.dataset.seatAvatar !== String(winnerId)) return false;
    const { left, top, width, height } = avatar.getBoundingClientRect();
    return width > 0 && height > 0 && left < window.innerWidth && top < window.innerHeight
      && left + width > 0 && top + height > 0;
  });
}

function burstFrom(avatar, layer, signal) {
  const { x, y } = centre(avatar);
  const origin = { x: x / window.innerWidth, y: y / window.innerHeight };
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.setAttribute("data-win-confetti", "");
  canvas.style.animationDuration = `${REVEAL_AFTER_CHIME_MS + CONFETTI_FALL_MS}ms`;
  layer.appendChild(canvas);
  const burst = confetti.create(canvas, { resize: true, disableForReducedMotion: true });
  signal.addEventListener("abort", () => {
    burst.reset();
    canvas.remove();
  });
  const compact = window.innerWidth < 700;
  burst({
    origin,
    // Aim mostly up from the cockpit, leaving paper visible down the
    // side of the result card. Scale the arc with the space above the seat.
    angle: 90 + (origin.x - 0.5) * (compact ? 33 : 58),
    spread: compact ? 35 : 72,
    startVelocity: Math.min(94, Math.max(40, y * 0.096)),
    gravity: 1.4,
    ticks: 300,
    scalar: compact ? 0.85 : 1.1,
    particleCount: compact ? 80 : 130,
    colors: ["#fbbf24", "#f59e0b", "#d97706", "#ffffff", "#fef3c7"],
  });
}

function shineAvatar(avatar, cue, layer, signal) {
  return new Promise(resolve => {
    let timer;
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      resolve();
    });
    // Recheck the clock after each wait in case the sound decoded while
    // the board was moving. Muted games use the same beat without waiting.
    function atChime(lead, run) {
      const wait = cue.startedAt + CHIME_MS - lead - performance.now();
      if (wait > 1) timer = setTimeout(() => atChime(lead, run), wait);
      else run();
    }
    atChime(SHINE_LEAD_MS, () => {
      avatar.setAttribute("data-winner-avatar", "");
      atChime(0, () => {
        if (cue.isWinner && layer) burstFrom(avatar, layer, signal);
        timer = setTimeout(resolve, REVEAL_AFTER_CHIME_MS);
      });
    });
  });
}

export function revealWinner(board, event, cue, layer) {
  const { payload: { winnerId, pauseMs }, signal, onComplete } = event;
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const skip = () => {
    cue?.play();
    onComplete();
  };
  if (!board || winnerId == null || document.hidden || motion.matches) return skip();

  document.addEventListener("visibilitychange", skip, { signal });
  motion.addEventListener("change", skip, { signal });
  const start = () => {
    cue?.play();
    animateWinner(board, event, cue, layer);
  };
  // Give the settled move a beat before lifting the pieces and playing the music.
  if (!pauseMs) return start();
  const pause = setTimeout(start, pauseMs);
  signal.addEventListener("abort", () => clearTimeout(pause));
}

function animateWinner(board, { payload: { winnerId, origin }, signal, onReveal, onComplete }, cue, layer) {
  const pieces = Array.from(board.querySelectorAll("[data-piece-owner]"))
    .filter(piece => piece.dataset.pieceOwner === String(winnerId) && piece.getAnimations);
  const avatar = cue && winnerAvatar(board, winnerId);
  if (!pieces.length && !avatar) return onComplete();

  // Measure before animating. The real pieces stay in board space through
  // zoom and pan, and individual translate leaves each road's rotation intact.
  const start = centre(pieces.find(piece => piece.dataset.boardPiece === origin) ?? board);
  const distances = pieces.map(piece => {
    const { x, y } = centre(piece);
    return Math.hypot(x - start.x, y - start.y);
  });
  const nearest = Math.min(...distances);
  const span = Math.max(...distances) - nearest;
  pieces.forEach((piece, i) => {
    const delay = span ? SPREAD_MS * (distances[i] - nearest) / span : 0;
    piece.style.setProperty("--winner-delay", `${delay}ms`);
    piece.setAttribute("data-winner-wave", "");
  });

  const clearHighlights = () => {
    avatar?.removeAttribute("data-winner-avatar");
    for (const piece of pieces) {
      piece.removeAttribute("data-winner-wave");
      piece.style.removeProperty("--winner-delay");
    }
  };
  signal.addEventListener("abort", clearHighlights);
  const lifts = pieces.flatMap(piece => piece.getAnimations())
    .filter(animation => animation.animationName === "settlehex-winner-lift");
  const pending = lifts.map(animation => animation.finished);
  if (avatar) pending.push(shineAvatar(avatar, cue, layer, signal));
  Promise.allSettled(pending).then(() => {
    if (signal.aborted) return;
    if (!avatar || !cue.isWinner || !layer) return onComplete();
    // Results can open while the canvas is still tumbling behind the dialog.
    // Keep cancellation active through the fall, including after dismissal.
    clearHighlights();
    signal.removeEventListener("abort", clearHighlights);
    const timeout = setTimeout(onComplete, CONFETTI_FALL_MS);
    signal.addEventListener("abort", () => clearTimeout(timeout));
    onReveal();
  });
}
