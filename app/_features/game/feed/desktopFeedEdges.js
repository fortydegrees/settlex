// Locate just the line at the top edge. Chat rows can wrap or contain player
// menus, so applying a fixed gradient to the whole list cuts names in half.
function chatEdge(viewport) {
  const rows = viewport.firstElementChild?.children;
  if (!rows?.length) return { ink: 1, end: 0 };
  const top = viewport.scrollTop;
  const inset = rows[0].offsetTop;
  let low = 0;
  let high = rows.length;
  while (low + 1 < high) {
    const mid = (low + high) >> 1;
    if (rows[mid].offsetTop <= top + inset) low = mid;
    else high = mid;
  }
  const row = rows[low];
  const lineHeight = parseFloat(getComputedStyle(row).lineHeight);
  const line = Math.floor((top + inset - row.offsetTop) / lineHeight);
  const y = row.offsetTop + line * lineHeight - top;
  const amount = Math.max(0, Math.min(1, (y + 4) / (inset + 4)));
  return { ink: amount * amount * (3 - 2 * amount), end: Math.max(0, y + lineHeight - 2) };
}

export function updateDesktopFeedEdges(viewport, feed, state) {
  const atTop = viewport.scrollTop <= 0;
  const atBottom = viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop <= 2;
  const edge = !atTop && feed === "chat" ? chatEdge(viewport) : null;
  // Scroll feedback stays on the viewport, without re-rendering the transcript.
  viewport.style.setProperty("--feed-ink", edge?.ink ?? (atTop ? 1 : 0));
  viewport.style.setProperty("--feed-line-end", (edge?.end ?? 0) + "px");
  viewport.style.setProperty("--feed-top", edge ? (edge.end + 4) + "px" : "16px");
  viewport.style.setProperty("--feed-bottom", atBottom ? "0px" : "16px");
  viewport.toggleAttribute("data-browsing", !atBottom && !state.shouldAutoScrollRef.current);
}
