import { describe, expect, it, vi } from "vitest";
import { SITE_NAV_LINKS, createAutoLoadWatcher, describeListProgress, groupRows, isNavLinkCurrent, resolveColumns, skeletonWidth } from "./pageKit";

describe("resolveColumns", () => {
  it("makes the first column primary unless one is marked, and always shows it on phones", () => {
    const first = resolveColumns([{ key: "a", phone: "hide" }, { key: "b" }]);
    expect(first.primaryKey).toBe("a");
    expect(first.columns[0]).toMatchObject({ isPrimary: true, phone: "show" });

    const marked = resolveColumns([{ key: "rank" }, { key: "player", primary: true }]);
    expect(marked.primaryKey).toBe("player");
    expect(marked.columns.map((column) => column.isPrimary)).toEqual([false, true]);
  });

  it("drops meta and hidden columns from the phone grid but keeps them on desktop", () => {
    const layout = resolveColumns([
      { key: "who", width: "1fr" },
      { key: "score", width: "4rem", numeric: true },
      { key: "mode", width: "6rem", phone: "meta" },
      { key: "rate", width: "5rem", phone: "hide" },
    ]);
    expect(layout.template).toBe("1fr 4rem 6rem 5rem");
    expect(layout.phoneTemplate).toBe("1fr 4rem");
  });

  it("uses a phone width when given and aligns numeric columns to the end", () => {
    const layout = resolveColumns([
      { key: "rank", width: "3rem", phoneWidth: "2rem", numeric: true },
      { key: "player", primary: true },
      { key: "bogus", phone: "sideways" },
    ]);
    expect(layout.phoneTemplate).toBe("2rem minmax(0, 2fr) minmax(0, 1fr)");
    expect(layout.columns[0].align).toBe("end");
    expect(layout.columns[2].phone).toBe("show");
  });

  it("handles no columns", () => {
    expect(resolveColumns([])).toMatchObject({ columns: [], primaryKey: null, template: "" });
  });
});

describe("describeListProgress", () => {
  it("counts against a known total", () => {
    expect(describeListProgress({ shown: 20, total: 134 })).toEqual({ text: "Showing 20 of 134", canLoadMore: true });
    expect(describeListProgress({ shown: 1200, total: 4500 }).text).toBe("Showing 1,200 of 4,500");
  });

  it("says when everything is shown and stops offering more", () => {
    expect(describeListProgress({ shown: 134, total: 134 })).toEqual({ text: "Showing all 134 results", canLoadMore: false });
    expect(describeListProgress({ shown: 1, total: 1 })).toEqual({ text: "Showing the only result", canLoadMore: false });
  });

  it("falls back to the caller's cursor when the total is unknown", () => {
    expect(describeListProgress({ shown: 20, hasMore: true })).toEqual({ text: "Showing 20 results", canLoadMore: true });
    expect(describeListProgress({ shown: 20, hasMore: false }).canLoadMore).toBe(false);
  });

  it("shows nothing before the first page", () => {
    expect(describeListProgress({ shown: 0, total: 0 })).toEqual({ text: "", canLoadMore: false });
  });
});

describe("groupRows", () => {
  it("keeps one unlabelled group without a groupBy", () => {
    expect(groupRows([1, 2])).toEqual([{ key: null, rows: [1, 2] }]);
  });

  it("splits consecutive runs in the order given", () => {
    const groups = groupRows(["a1", "a2", "b1", "a3"], (value) => value[0]);
    expect(groups.map((group) => [group.key, group.rows])).toEqual([
      ["a", ["a1", "a2"]],
      ["b", ["b1"]],
      ["a", ["a3"]],
    ]);
  });
});

describe("SITE_NAV_LINKS", () => {
  it("lists only public sections, the same for signed-in and signed-out players", () => {
    expect(SITE_NAV_LINKS.map((link) => link.label)).toEqual(["Play", "Lobbies", "Leaderboard"]);
  });
});

describe("isNavLinkCurrent", () => {
  it("marks a section current on its route and below it", () => {
    expect(isNavLinkCurrent("/lobbies", "/lobbies")).toBe(true);
    expect(isNavLinkCurrent("/lobbies", "/lobbies/abc?tab=x")).toBe(true);
    expect(isNavLinkCurrent("/lobbies", "/lobbies-archive")).toBe(false);
    expect(isNavLinkCurrent("/history/", "/history")).toBe(true);
  });

  it("marks home current only on the homepage", () => {
    expect(isNavLinkCurrent("/", "/")).toBe(true);
    expect(isNavLinkCurrent("/", "/history")).toBe(false);
    expect(isNavLinkCurrent("/", undefined)).toBe(false);
  });
});

describe("skeletonWidth", () => {
  it("is stable across renders and short for numbers", () => {
    expect(skeletonWidth(2, 1)).toBe(skeletonWidth(2, 1));
    expect(new Set([0, 1, 2, 3].map((row) => skeletonWidth(row, 0))).size).toBeGreaterThan(1);
    expect(skeletonWidth(0, 2, { numeric: true })).toMatch(/rem$/);
  });
});

describe("createAutoLoadWatcher", () => {
  // A stand-in IntersectionObserver: like the real one, a newly observing
  // instance reports the marker's current visibility straight away.
  function harness({ inView = true } = {}) {
    const state = { inView, live: [] };
    class FakeObserver {
      constructor(callback) {
        this.callback = callback;
      }
      observe() {
        state.live.push(this);
        if (state.inView) this.callback([{ isIntersecting: true }]);
      }
      disconnect() {
        state.live = state.live.filter((observer) => observer !== this);
      }
    }
    const onLoadMore = vi.fn();
    const watcher = createAutoLoadWatcher({}, { Observer: FakeObserver });
    return { state, onLoadMore, watcher, update: (armed, shown) => watcher.update({ armed, shown, onLoadMore }) };
  }

  it("asks for the next page when the marker is in reach, once per page", () => {
    const { onLoadMore, update } = harness();
    update(true, 12);
    expect(onLoadMore).toHaveBeenCalledTimes(1);
    update(false, 12); // loading
    update(true, 24); // page arrived, marker still in reach
    expect(onLoadMore).toHaveBeenCalledTimes(2);
  });

  it("does not fire again after a load that adds no rows", () => {
    const { state, onLoadMore, update } = harness();
    update(true, 12);
    update(false, 12);
    update(true, 12); // nothing new came back; the marker is still in view
    update(true, 12); // later renders change nothing either
    expect(onLoadMore).toHaveBeenCalledTimes(1);
    expect(state.live).toHaveLength(0);
  });

  it("treats a Load more press like its own fire", () => {
    const { state, onLoadMore, update } = harness({ inView: false });
    update(true, 12);
    update(false, 12); // the button started a load
    state.inView = true;
    update(true, 12); // and it added nothing
    expect(onLoadMore).not.toHaveBeenCalled();
  });

  it("stays quiet after an error until a retry brings rows", () => {
    const { onLoadMore, update } = harness();
    update(true, 12);
    update(false, 12); // loading, then failed: armed stays false
    update(false, 12);
    expect(onLoadMore).toHaveBeenCalledTimes(1);
    update(true, 24); // Try again succeeded
    expect(onLoadMore).toHaveBeenCalledTimes(2);
  });

  it("watches again when the list shrinks (a filter reset) and stops on dispose", () => {
    const { state, onLoadMore, update, watcher } = harness();
    update(true, 48);
    update(false, 48);
    update(true, 12);
    expect(onLoadMore).toHaveBeenCalledTimes(2);
    state.inView = false;
    update(false, 12);
    update(true, 24);
    expect(state.live).toHaveLength(1);
    watcher.dispose();
    expect(state.live).toHaveLength(0);
  });
});
