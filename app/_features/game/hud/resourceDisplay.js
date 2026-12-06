import { createContext } from "react";
import { readBrowserStorage, writeBrowserStorage } from "../../../../lib/client/browserStorage";

const STORAGE_KEY = "settlehex:resourceDrawerDisplay";
export const DEFAULT_RESOURCE_DISPLAY = "icons";
export const RESOURCE_DISPLAY_OPTIONS = [
  { value: "icons", label: "Icons" },
  { value: "cards", label: "Cards" },
];

export const ResourceDisplayContext = createContext(DEFAULT_RESOURCE_DISPLAY);
// A study can control its own preference without changing the player's settings.
export const ResourceDrawerPreview = createContext(null);

export function readResourceDisplay() {
  try {
    return readBrowserStorage(globalThis.window?.localStorage, STORAGE_KEY) === "cards" ? "cards" : DEFAULT_RESOURCE_DISPLAY;
  } catch {
    return DEFAULT_RESOURCE_DISPLAY;
  }
}

export function saveResourceDisplay(display) {
  try {
    writeBrowserStorage(globalThis.window?.localStorage, STORAGE_KEY, display);
  } catch {
    // The choice still applies to this game if the browser blocks storage.
  }
}
