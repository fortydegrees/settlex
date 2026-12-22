// Playwright CLI run-code on /dev/duel-study#hand or #seven, before the first roll.
async page => {
  const url = new URL(page.url());
  if (!["localhost", "127.0.0.1"].includes(url.hostname) || url.pathname !== "/dev/duel-study") {
    throw new Error("Open a local /dev/duel-study match first.");
  }
  const reduced = await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  await page.getByRole("button", { name: "Roll dice", exact: true }).click();
  const pair = page.locator(".duel-dice");
  if (!reduced) {
    await page.waitForFunction(() =>
      document.querySelectorAll(".duel-dice .jk-die-body").length === 2 &&
      [...document.querySelectorAll(".duel-dice .jk-die-body")].every(die =>
        die.getAnimations().some(animation => animation.playState === "running")
      ), null, { timeout: 2500 });
  }
  await pair.getByText(/^Rolled /).waitFor({ state: "attached", timeout: 3000 });
  const faces = await pair.evaluate(async el => {
    await Promise.all(el.getAnimations({ subtree: true }).map(animation => animation.finished));
    if (getComputedStyle(el).opacity !== "1") throw new Error("Dice stayed hidden.");
    // Count actual pips on the forward-facing sides, independently of the roll announcement.
    return [...el.querySelectorAll(".jk-die")].map(die => {
      const front = [...die.querySelectorAll("[data-die-side]")].find(face => {
        // The determinant is the projected area of the unit square.
        const { a, b, c, d } = face.transform.baseVal.consolidate()?.matrix ?? {};
        return getComputedStyle(face).visibility === "visible" && a * d - b * c > 0.9;
      });
      return front?.querySelectorAll("circle").length;
    });
  });
  // Wait for the optional corner move or the fade. An open picker can
  // hide the parked pair while its buttons are using that space.
  await page.waitForFunction(() => {
    const dice = document.querySelector(".duel-dice");
    return dice.dataset.position !== "center" || getComputedStyle(dice).opacity === "0";
  }, null, { timeout: 2500 });
  const position = await pair.evaluate(async el => {
    await Promise.allSettled(el.getAnimations({ subtree: true }).map(animation => animation.finished));
    if (getComputedStyle(el).opacity === "0") return "hidden";
    const rect = el.querySelector(".duel-dice__pair").getBoundingClientRect();
    if (rect.left < innerWidth / 2 || rect.right > innerWidth || rect.top < 0 || rect.bottom > innerHeight) {
      throw new Error("The dice did not settle on the right of the screen.");
    }
    return el.dataset.position;
  });
  await page.getByRole("button", { name: "Open game log" }).click();
  const logged = page.locator(".settlehex-ui-log-die");
  await logged.nth(1).waitFor();
  const expected = await logged.evaluateAll(dice => dice.slice(-2).map(die => die.querySelectorAll("circle").length));
  if (faces.length !== 2 || faces.some((value, i) => value !== expected[i])) {
    throw new Error(`Dice showed ${faces}, log recorded ${expected}.`);
  }
  return { faces, reduced, position };
}
