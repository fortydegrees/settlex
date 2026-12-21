import { readBrowserStorage } from "../../../lib/client/browserStorage.js";
import { DEFAULT_THEME_ID, resolveThemeId, SETTLEHEX_THEME_STORAGE_KEY } from "./themes.js";

export function readStoredThemeId() {
  if (typeof window === "undefined") return DEFAULT_THEME_ID;
  try {
    return resolveThemeId(readBrowserStorage(window.localStorage, SETTLEHEX_THEME_STORAGE_KEY));
  } catch {
    return DEFAULT_THEME_ID;
  }
}
