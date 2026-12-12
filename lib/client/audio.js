import { readBrowserStorage } from "./browserStorage.js";

export const AUDIO_MUTE_STORAGE_KEY = "settlehex:audioMuted";

export function readStoredMute() {
  if (typeof window === "undefined") return false;
  try {
    return readBrowserStorage(window.localStorage, AUDIO_MUTE_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

// Keep the theme's paths stable for cue plans and dice timing. Only the URL
// handed to the browser needs a content version. Custom sources pass through.
const versions = JSON.parse(process.env.NEXT_PUBLIC_SETTLEHEX_SOUND_VERSIONS || "{}");

export function soundUrl(src) {
  return Object.hasOwn(versions, src) ? `${src}?v=${versions[src]}` : src;
}
