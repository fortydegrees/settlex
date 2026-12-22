import { afterEach, describe, expect, it, vi } from "vitest";
import {
  LEFT_META_RAIL_DESKTOP_DEFAULT_WIDTH,
  LEFT_META_RAIL_DESKTOP_MAX_WIDTH,
  LEFT_META_RAIL_DESKTOP_MIN_WIDTH,
  LEFT_META_RAIL_DESKTOP_STORAGE_KEY,
  clampLeftMetaRailDesktopPanelWidth,
  readLeftMetaRailDesktopPrefs,
  writeLeftMetaRailDesktopPrefs,
} from "../leftMetaRailPreferences";

const createMemoryStorage = (initialState = {}) => {
  const store = new Map(Object.entries(initialState));

  return {
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(key, String(value));
    },
    removeItem(key) {
      store.delete(key);
    },
  };
};

afterEach(() => vi.unstubAllGlobals());

describe("leftMetaRailPreferences", () => {
  it("keeps portrait overlays separate from docked panels across rotations and matches", () => {
    const storage = createMemoryStorage();
    const dock = { matchID: "first" };
    const overlay = { ...dock, overlay: true };
    expect(readLeftMetaRailDesktopPrefs(storage, overlay).openPanels).toEqual([]);
    writeLeftMetaRailDesktopPrefs(storage, { openPanels: ["log"], customWidth: true, panelWidth: 340 }, overlay);
    expect(readLeftMetaRailDesktopPrefs(storage, dock).openPanels).toEqual(["log", "chat"]);
    writeLeftMetaRailDesktopPrefs(storage, { openPanels: ["chat"], customWidth: true, panelWidth: 425 }, dock);
    expect(readLeftMetaRailDesktopPrefs(storage, overlay)).toMatchObject({ openPanels: ["log"], panelWidth: 340 });
    expect(readLeftMetaRailDesktopPrefs(storage, { ...overlay, matchID: "second" }))
      .toMatchObject({ openPanels: [], panelWidth: 340 });
  });

  it("uses defaults and keeps local resize choices when storage access is denied", () => {
    vi.stubGlobal("window", {
      get localStorage() { throw new DOMException("Blocked", "SecurityError"); },
    });
    expect(readLeftMetaRailDesktopPrefs()).toMatchObject({
      openPanels: ["log", "chat"],
      panelWidth: LEFT_META_RAIL_DESKTOP_DEFAULT_WIDTH,
    });
    expect(writeLeftMetaRailDesktopPrefs(undefined, {
      openPanels: ["chat"], panelWidth: 400, customWidth: true,
    })).toMatchObject({ openPanels: ["chat"], panelWidth: 400, customWidth: true });
  });

  it("clamps panel width to sane desktop bounds", () => {
    expect(clampLeftMetaRailDesktopPanelWidth(10)).toBe(
      LEFT_META_RAIL_DESKTOP_MIN_WIDTH
    );
    expect(clampLeftMetaRailDesktopPanelWidth(999)).toBe(
      LEFT_META_RAIL_DESKTOP_MAX_WIDTH
    );
    expect(clampLeftMetaRailDesktopPanelWidth(360)).toBe(360);
  });

  it("reads safe defaults when storage is empty or invalid", () => {
    expect(readLeftMetaRailDesktopPrefs(createMemoryStorage())).toEqual({
      openPanels: ["log", "chat"],
      panelWidth: LEFT_META_RAIL_DESKTOP_DEFAULT_WIDTH,
      panelHeights: {},
    });

    expect(
      readLeftMetaRailDesktopPrefs(
        createMemoryStorage({
          [LEFT_META_RAIL_DESKTOP_STORAGE_KEY]: "{not-json",
        })
      )
    ).toEqual({
      openPanels: ["log", "chat"],
      panelWidth: LEFT_META_RAIL_DESKTOP_DEFAULT_WIDTH,
      panelHeights: {},
    });
  });

  it("restores a fold only in the same match and shares resized dimensions", () => {
    const storage = createMemoryStorage();

    writeLeftMetaRailDesktopPrefs(storage, {
      openPanels: ["chat", "chat", "bogus"],
      panelWidth: 999,
      customWidth: true,
      panelHeights: { log: 0.4, chat: 123 },
    }, { matchID: "first" });

    const sizes = {
      panelWidth: LEFT_META_RAIL_DESKTOP_MAX_WIDTH,
      customWidth: true,
      panelHeights: { log: 0.4 },
    };
    expect(readLeftMetaRailDesktopPrefs(storage, { matchID: "first" })).toEqual({
      ...sizes, openPanels: ["chat"],
    });
    expect(readLeftMetaRailDesktopPrefs(storage, { matchID: "second" })).toEqual({
      ...sizes, openPanels: ["log", "chat"],
    });
  });

  it("ignores old browser-wide minimisation even when both panels were closed", () => {
    const storage = createMemoryStorage({
      [LEFT_META_RAIL_DESKTOP_STORAGE_KEY]: JSON.stringify({
        openPanels: [], panelWidth: 320, customWidth: true,
      }),
    });
    expect(readLeftMetaRailDesktopPrefs(storage, { matchID: "new" })).toMatchObject({
      openPanels: ["log", "chat"], panelWidth: 320, customWidth: true,
    });
  });
});
