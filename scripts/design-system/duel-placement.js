// Playwright CLI run-code on a fresh /dev/duel-study at the viewport under test.
async page => {
  const url = new URL(page.url());
  if (!["localhost", "127.0.0.1"].includes(url.hostname) || url.pathname !== "/dev/duel-study") {
    throw new Error("Open a fresh local /dev/duel-study match first.");
  }
  const results = {};
  for (const [piece, kind] of [["settlement", "node"], ["road", "edge"]]) {
    // Aim near the middle of the board, then take the first adjacent road.
    const target = page.locator(`.duel-target[data-kind="${kind}"]`).nth(kind === "node" ? 21 : 0);
    const box = await target.boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    const preview = page.locator('.duel-ghost[data-picked="true"] [style*="background-image"]');
    const art = await preview.evaluate(el => el.style.backgroundImage);
    await page.getByRole("button", { name: `Place ${piece}`, exact: true }).click();

    // Only the opening player's first copy of this piece is on the board.
    // Follow the actual artwork through the swap, including the rotated road.
    const drift = await page.locator(".game-board-viewport").evaluate(async (board, art) => {
      const deadline = performance.now() + 3000;
      let moving, last;
      while (performance.now() < deadline) {
        await new Promise(requestAnimationFrame);
        const piece = [...board.querySelectorAll('[style*="background-image"]')].find(
          el => !el.closest(".duel-ghost") && el.style.backgroundImage === art
        );
        if (!piece) continue;
        const rect = piece.getBoundingClientRect();
        if (moving && moving !== piece) {
          return Math.max(...["left", "top", "right", "bottom"].map(k => Math.abs(rect[k] - last[k])));
        }
        moving = piece;
        last = rect;
      }
      throw new Error("No animated placement followed by a settled piece was observed.");
    }, art);
    if (drift > 1) throw new Error(`${piece} jumped ${drift.toFixed(2)}px on landing.`);
    results[piece] = drift;
  }
  return results;
}
