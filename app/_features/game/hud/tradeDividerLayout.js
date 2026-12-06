// Positions are in divider heights. Each chevron is one unit wide.
export function layoutTradeDivider(anchors, width) {
  const markerGap = .125;
  const step = 1 + markerGap;
  const spanOf = group => 1 + (group.items.length - 1) * step;
  const startOf = group => Math.max(0, Math.min(group.center - spanOf(group) / 2, width - spanOf(group)));
  const groups = [];
  const ordered = [...anchors].sort((a, b) => a.x - b.x || a.side.localeCompare(b.side));
  for (const anchor of ordered) {
    let group = { items: [anchor], center: anchor.x };
    // Keep nearby markers in tile order and split their displacement equally.
    while (groups.length) {
      const previous = groups.at(-1);
      const total = previous.items.length + group.items.length;
      if (startOf(group) >= startOf(previous) + spanOf(previous) + markerGap) break;
      groups.pop();
      group = {
        center: (previous.center * previous.items.length + group.center * group.items.length) / total,
        items: [...previous.items, ...group.items],
      };
    }
    groups.push(group);
  }

  const pieces = [];
  let lineStart = 0;
  function addRule(end, key) {
    if (end > lineStart) pieces.push({ key, type: "rule", left: lineStart / width, width: (end - lineStart) / width });
  }
  for (const group of groups) {
    const start = startOf(group);
    group.items.forEach(({ side, resource }, index) => {
      const left = start + index * step;
      const key = `${side}-${resource}`;
      // Half a chevron of clear glass on either side, as with the log labels.
      addRule(left - .5, `rule-${key}`);
      pieces.push({ key, type: side, left: left / width, width: 1 / width });
      lineStart = left + 1.5;
    });
  }
  addRule(width, "rule-end");
  return pieces;
}
