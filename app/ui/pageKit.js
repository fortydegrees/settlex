// Pure layout and copy rules for the page kit (PageFrame, DataList, LoadMore).
// Kept free of JSX so node-run tests can exercise them directly.

export const PAGE_WIDTHS = Object.freeze({
  narrow: "max-w-2xl",
  default: "max-w-5xl",
  wide: "max-w-7xl",
});

// Default site navigation for standalone pages: public sections only, so the
// nav reads the same signed in or out. Your own pages (profile, your games)
// live in the account menu. Routes other than "/" are the planned
// destinations; pages pass their own `nav` until those routes exist.
export const SITE_NAV_LINKS = Object.freeze([
  Object.freeze({ label: "Play", href: "/" }),
  Object.freeze({ label: "Lobbies", href: "/lobbies" }),
  Object.freeze({ label: "Leaderboard", href: "/leaderboard" }),
]);

const PHONE_MODES = new Set(["show", "meta", "hide"]);
const DEFAULT_WIDTH = "minmax(0, 1fr)";

// Normalises DataList columns. One column is primary (the first marked
// `primary`, else the first): it holds the row link and is always shown.
// On phones every other column either stays a cell (`phone: "show"`), folds
// into a caption line under the primary cell (`"meta"`), or drops (`"hide"`).
export function resolveColumns(columns = []) {
  if (columns.length === 0) {
    return { columns: [], primaryKey: null, template: "", phoneTemplate: "" };
  }
  const primaryKey = (columns.find((column) => column.primary) ?? columns[0]).key;
  const resolved = columns.map((column) => {
    const isPrimary = column.key === primaryKey;
    const phone = isPrimary ? "show" : PHONE_MODES.has(column.phone) ? column.phone : "show";
    const align = column.align === "end" || column.numeric ? "end" : "start";
    return {
      ...column,
      isPrimary,
      phone,
      align,
      numeric: Boolean(column.numeric),
      width: column.width ?? (isPrimary ? "minmax(0, 2fr)" : DEFAULT_WIDTH),
    };
  });
  return {
    columns: resolved,
    primaryKey,
    template: resolved.map((column) => column.width).join(" "),
    phoneTemplate: resolved
      .filter((column) => column.phone === "show")
      .map((column) => column.phoneWidth ?? column.width)
      .join(" "),
  };
}

const formatCount = (value) => new Intl.NumberFormat("en-GB").format(value);

// Copy and availability for the "load more" footer. `total` may be unknown;
// then `hasMore` from the caller's cursor decides whether more can load.
export function describeListProgress({ shown = 0, total, hasMore } = {}) {
  const knownTotal = Number.isFinite(total) ? Math.max(total, shown) : null;
  const canLoadMore = knownTotal === null ? Boolean(hasMore) : shown < knownTotal;
  const noun = (count) => (count === 1 ? "result" : "results");
  if (shown === 0) return { text: "", canLoadMore };
  if (knownTotal === null) {
    return { text: `Showing ${formatCount(shown)} ${noun(shown)}`, canLoadMore };
  }
  if (!canLoadMore) {
    return {
      text: shown === 1 ? "Showing the only result" : `Showing all ${formatCount(knownTotal)} ${noun(knownTotal)}`,
      canLoadMore,
    };
  }
  return { text: `Showing ${formatCount(shown)} of ${formatCount(knownTotal)}`, canLoadMore };
}

// Splits rows into runs that share a group key, in the order given (callers
// sort; a key that comes back later starts a new run). With no `groupBy` the
// whole list is one unlabelled group.
export function groupRows(rows = [], groupBy) {
  if (typeof groupBy !== "function") return [{ key: null, rows }];
  const groups = [];
  for (const row of rows) {
    const key = groupBy(row);
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.rows.push(row);
    else groups.push({ key, rows: [row] });
  }
  return groups;
}

// Skeleton bars vary in length so a loading list reads as rows of text rather
// than a grid of identical blocks. Deterministic: no layout shift between renders.
const SKELETON_WIDTHS = ["72%", "48%", "60%", "36%", "54%", "66%", "42%"];
export function skeletonWidth(rowIndex, columnIndex, { numeric = false } = {}) {
  if (numeric) return columnIndex % 2 === 0 ? "2.5rem" : "3rem";
  return SKELETON_WIDTHS[(rowIndex * 3 + columnIndex * 2) % SKELETON_WIDTHS.length];
}

// A nav link is current on its own route and below it ("/lobbies/abc" is
// within Lobbies); the home link is current only on "/".
export function isNavLinkCurrent(href, currentPath) {
  if (!currentPath || !href) return false;
  const clean = (value) => (value.length > 1 ? value.replace(/\/+$/, "") : value);
  const target = clean(href);
  const path = clean(currentPath.split(/[?#]/)[0]);
  if (target === "/") return path === "/";
  return path === target || path.startsWith(`${target}/`);
}

// Watches the invisible marker at a paged list's foot and asks for the next
// page when it comes within reach. `update({ armed, shown, onLoadMore })` runs
// after every render: `armed` (not loading, no error) only gates watching. A
// page is asked for at most once per list size: when a load starts, the size
// it started from is noted, and watching resumes only once `shown` differs, so
// a load that adds no rows stays quiet instead of firing again while the
// marker is still in view. A shrunk list (a filter reset) watches again.
export function createAutoLoadWatcher(marker, { rootMargin = "0px", Observer = globalThis.IntersectionObserver } = {}) {
  let observer = null;
  let loadedFrom = null;
  let current = { armed: false, shown: 0, onLoadMore: null };

  const stop = () => {
    observer?.disconnect();
    observer = null;
  };
  const start = () => {
    if (observer || !marker || typeof Observer !== "function") return;
    observer = new Observer(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        stop();
        loadedFrom = current.shown;
        current.onLoadMore?.();
      },
      { rootMargin }
    );
    observer.observe(marker);
  };

  return {
    update(next) {
      // A load started elsewhere (the button) counts too.
      if (current.armed && !next.armed) loadedFrom = next.shown;
      current = next;
      if (current.armed && current.shown !== loadedFrom) start();
      else stop();
    },
    dispose: stop,
  };
}
