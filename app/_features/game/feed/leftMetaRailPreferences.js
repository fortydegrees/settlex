import { getLocalStorage, readBrowserStorage, writeBrowserStorage } from "../../../../lib/client/browserStorage.js";
export const LEFT_META_RAIL_DESKTOP_STORAGE_KEY =
  "settlehex:left-meta-rail:desktop";
// A panel left open beside the board should not cover it after rotation.
const storageKey = (options) => options?.overlay
  ? "settlehex:left-meta-rail:overlay"
  : LEFT_META_RAIL_DESKTOP_STORAGE_KEY;
export const LEFT_META_RAIL_DESKTOP_MIN_WIDTH = 300;
export const LEFT_META_RAIL_DESKTOP_DEFAULT_WIDTH = 350;
export const LEFT_META_RAIL_DESKTOP_MAX_WIDTH = 448;

const desktopPanelIds = new Set(["log", "chat"]);

const normalizeOpenPanels = (nextPanels) => {
  if (!Array.isArray(nextPanels)) return ["log", "chat"];

  return Array.from(
    new Set(
      nextPanels.filter(
        (panelId) => typeof panelId === "string" && desktopPanelIds.has(panelId)
      )
    )
  );
};

export const clampLeftMetaRailDesktopPanelWidth = (
  panelWidth,
  { viewportWidth } = {}
) => {
  const numericWidth = Number(panelWidth);
  const viewportCap = Number.isFinite(viewportWidth)
    ? Math.max(LEFT_META_RAIL_DESKTOP_MIN_WIDTH, viewportWidth - 220)
    : LEFT_META_RAIL_DESKTOP_MAX_WIDTH;
  const maxWidth = Math.min(LEFT_META_RAIL_DESKTOP_MAX_WIDTH, viewportCap);

  if (!Number.isFinite(numericWidth)) {
    return Math.min(LEFT_META_RAIL_DESKTOP_DEFAULT_WIDTH, maxWidth);
  }

  return Math.max(
    LEFT_META_RAIL_DESKTOP_MIN_WIDTH,
    Math.min(maxWidth, Math.round(numericWidth))
  );
};

export const normalizeLeftMetaRailDesktopPrefs = (
  value,
  { overlay, initialOpenPanels = overlay ? [] : ["log", "chat"], viewportWidth } = {}
) => {
  const fallbackOpenPanels = normalizeOpenPanels(initialOpenPanels);
  const hasExplicitOpenPanels = Array.isArray(value?.openPanels);

  return {
    openPanels: hasExplicitOpenPanels
      ? normalizeOpenPanels(value.openPanels)
      : fallbackOpenPanels,
    panelWidth: clampLeftMetaRailDesktopPanelWidth(value?.panelWidth, {
      viewportWidth,
    }),
    // Older saves always wrote 350, even though the display used an
    // automatic width. Only an explicit drag should override that layout.
    ...(value?.customWidth && Number.isFinite(value.panelWidth) ? { customWidth: true } : {}),
    panelHeights: Object.fromEntries(
      Object.entries(value?.panelHeights ?? {}).filter(([key, fraction]) =>
        desktopPanelIds.has(key) && Number.isFinite(fraction) && fraction > 0 && fraction <= 1
      )
    ),
  };
};

export function readLeftMetaRailDesktopPrefs(
  storage = getLocalStorage(),
  options
) {
  try {
    const raw = readBrowserStorage(storage, storageKey(options));
    if (!raw) {
      return normalizeLeftMetaRailDesktopPrefs(null, options);
    }

    const saved = JSON.parse(raw);
    // Sizes travel between games. A fold only applies when returning to
    // the same table, including after a reload or a narrow window.
    if (saved && saved.matchID !== options?.matchID) delete saved.openPanels;
    return normalizeLeftMetaRailDesktopPrefs(saved, options);
  } catch (error) {
    return normalizeLeftMetaRailDesktopPrefs(null, options);
  }
}

export function writeLeftMetaRailDesktopPrefs(
  storage = getLocalStorage(),
  prefs,
  options
) {
  const normalized = normalizeLeftMetaRailDesktopPrefs(prefs, options);

  try {
    writeBrowserStorage(storage,
      storageKey(options),
      JSON.stringify({ ...normalized, matchID: options?.matchID })
    );
  } catch (error) {
    // ignore storage failures
  }

  return normalized;
}
