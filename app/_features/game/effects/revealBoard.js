import "./revealBoard.css";

// Animate the real board in place. Any interaction immediately restores the
// normal hit targets and HUD, without cancelling the event or the start sound.
export function revealBoard(board) {
  const screen = board?.closest(".settlehex-game-screen");
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (!screen || document.hidden || motion.matches) return;
  screen.setAttribute("data-board-reveal", "");
  const capture = { capture: true, passive: true };
  const timer = setTimeout(stop, 720);
  function stop() {
    screen.removeAttribute("data-board-reveal");
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", stop);
    window.removeEventListener("pointerdown", stop, capture);
    window.removeEventListener("keydown", stop, capture);
    window.removeEventListener("wheel", stop, capture);
    motion.removeEventListener("change", stop);
  }
  document.addEventListener("visibilitychange", stop);
  window.addEventListener("pointerdown", stop, capture);
  window.addEventListener("keydown", stop, capture);
  window.addEventListener("wheel", stop, capture);
  motion.addEventListener("change", stop);
  return stop;
}
