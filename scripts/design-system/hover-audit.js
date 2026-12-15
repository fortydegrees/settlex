// Playwright CLI run-code on the current local story or dev surface. See TESTING.md.
// Use a real pointer. Synthetic mouse events don't activate CSS :hover.
async page => {
  if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(page.url())) {
    throw new Error("Open a local Storybook iframe or dev page first.");
  }
  const controls = 'button:enabled, a[href], [role="button"], [role="switch"], [role="tab"]';
  const report = { animated: [], instant: [], inspect: [] };
  const rest = () => page.mouse.move(1, 1);
  await rest();
  await page.evaluate(async () => {
    await document.fonts.ready;
    if (document.querySelector(".sb-show-errordisplay, .sb-show-nopreview")) {
      throw new Error("The story did not render. Check the Storybook iframe first.");
    }
    if (!matchMedia("(hover: hover) and (prefers-reduced-motion: no-preference)").matches) {
      throw new Error("Use a hover-capable browser with normal motion.");
    }
  });

  // Only exercise controls whose centre is reachable in this viewport.
  // Do not scroll, click, or dismiss a popup to reach underlying controls.
  for (const control of await page.locator(controls).elementHandles()) {
    const hit = await control.evaluate(el => {
      const rect = el.getBoundingClientRect();
      const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2;
      if (!rect.width || !rect.height || !el.contains(document.elementFromPoint(x, y))) return null;
      const name = el.ariaLabel || el.innerText?.trim() || el.title || el.tagName;
      return { x, y, name: name.replace(/\s+/g, " ").slice(0, 55) };
    });
    if (!hit) {
      await control.dispose();
      continue;
    }

    // Sample the painted descendants as well as the hit target. A stationary
    // button can have a moving face, or a badge that snaps despite that motion.
    const recorder = await control.evaluateHandle(el => {
      // A fading textDecorationColor is invisible if the line itself
      // switches off as soon as the pointer leaves.
      const properties = ["backgroundColor", "color", "borderTopColor", "boxShadow",
        "opacity", "transform", "filter", "textDecorationColor", "textDecorationLine"];
      const targets = [el, ...el.querySelectorAll("*")].filter(node => !(node instanceof SVGElement) || node.tagName === "svg");
      const probes = [];
      for (const node of targets) {
        for (const pseudo of [null, "::before", "::after"]) {
          const style = getComputedStyle(node, pseudo);
          if (pseudo && style.content === "none") continue;
          for (const property of properties) {
            probes.push({ property, style, values: new Set(), initial: style[property] });
          }
        }
      }
      let frame;
      const sample = () => {
        for (const probe of probes) probe.values.add(probe.style[probe.property]);
        frame = requestAnimationFrame(sample);
      };
      sample();
      return (stop) => {
        if (stop) {
          cancelAnimationFrame(frame);
          return;
        }
        const result = { animated: [], instant: [] };
        for (const probe of probes) {
          const last = probe.style[probe.property];
          if (last !== probe.initial) {
            const intermediate = [...probe.values].some(value => value !== last && value !== probe.initial);
            result[intermediate ? "animated" : "instant"].push(probe.property);
          }
          probe.initial = last;
          probe.values.clear();
        }
        return { ...result, hovered: el.matches(":hover"), connected: el.isConnected };
      };
    });
    try {
      await page.mouse.move(hit.x, hit.y);
      // Allow the shared feedback, reveal and trailing row wash to settle.
      await page.waitForTimeout(320);
      const enter = await recorder.evaluate(read => read(false));
      await rest();
      await page.waitForTimeout(320);
      const leave = await recorder.evaluate(read => read(false));
      if (!enter.hovered || leave.hovered || !leave.connected) {
        report.inspect.push(hit.name);
        continue;
      }
      for (const kind of ["instant", "animated"]) {
        if (enter[kind].length || leave[kind].length) {
          report[kind].push({ name: hit.name, in: [...new Set(enter[kind])], out: [...new Set(leave[kind])] });
        }
      }
      if (!enter.instant.length && !leave.instant.length && !enter.animated.length && !leave.animated.length) {
        report.inspect.push(hit.name);
      }
    } finally {
      await recorder.evaluate(read => read(true)).catch(() => {});
      await recorder.dispose();
      await control.dispose();
      await rest();
    }
  }
  return report;
}
