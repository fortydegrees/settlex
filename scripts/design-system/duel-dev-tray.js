// Playwright CLI run-code on the local duel-full-hand sandbox at 1200 × 750.
async page => {
  const url = new URL(page.url());
  if (!["localhost", "127.0.0.1"].includes(url.hostname) || url.searchParams.get("preset") !== "duel-full-hand") {
    throw new Error("Open the local full-hand sandbox first.");
  }
  const fan = page.getByRole("button", { name: /^Development cards:/ });
  await fan.hover();
  return fan.evaluate(async button => {
    const dock = document.querySelector(".resource-action-build");
    const control = dock.querySelector(".dock-card-container");
    const tray = document.getElementById(button.getAttribute("aria-controls"));
    const row = tray.querySelector(".devcard-box");
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const width = control.getBoundingClientRect().width;
    if (!width || dock.inert || !tray.inert) throw new Error("Expected the build controls before opening.");

    // Measure what crosses the rim of the hand. A moving wrapper alone
    // doesn't guarantee that the cards or build buttons are visible.
    async function toggle(open) {
      button.click();
      const buttons = new Set(), cards = new Set();
      const deadline = performance.now() + 1000;
      while (performance.now() < deadline) {
        await new Promise(requestAnimationFrame);
        const scale = getComputedStyle(control).visibility === "visible"
          ? control.getBoundingClientRect().width / width : 0;
        const rect = row.getBoundingClientRect();
        const rise = getComputedStyle(row).visibility === "visible"
          ? (button.getBoundingClientRect().top - rect.top) / rect.height : 0;
        if (scale > .1 && scale < .95) buttons.add(Math.round(scale * 100));
        if (rise > .05 && rise < .95) cards.add(Math.round(rise * 100));
        if (rise > .02 && (!dock.inert || scale > .02)) {
          throw new Error("The build controls returned while the cards were still visible.");
        }
        if (dock.inert !== open || tray.inert === open) continue;
        if (open ? rise < 1 || scale > 0 : rise > 0 || scale < .99) continue;
        if (reduced ? buttons.size || cards.size : buttons.size < 2 || cards.size < 2) {
          throw new Error(`Unexpected motion on ${open ? "open" : "close"} with ${buttons.size} button and ${cards.size} card steps.`);
        }
        return { buttons: buttons.size, cards: cards.size };
      }
      throw new Error("The development tray did not settle.");
    }
    const opening = await toggle(true);
    await Promise.all(tray.getAnimations({ subtree: true }).map(animation => animation.finished));
    return { reduced, opening, closing: await toggle(false) };
  });
}
