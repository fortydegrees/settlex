"use client";

import { DEFAULT_THEME } from "../_features/game/effects/soundThemes";
import { readBrowserStorage } from "../../lib/client/browserStorage";

// One-shot sounds for moments outside a game, where the game's AudioManager
// doesn't run (sound guide, "Designed, waiting for their feature"). Same mute
// setting as everything else; sound is best-effort and never waited on.
export const UI_CUES = Object.freeze({
  "chat:message": DEFAULT_THEME["chat:message"],
  "lobby:join": { src: "/sounds/lobby-join.mp3", volume: 0.5 },
});

const AUDIO_MUTE_STORAGE_KEY = "settlehex:audioMuted";
const howls = new Map();

const isAudioMuted = () => {
  if (typeof window === "undefined") return true;
  try {
    return readBrowserStorage(window.localStorage, AUDIO_MUTE_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
};

// Starts fetching a cue so its first play isn't late.
export function loadUiCue(name) {
  const entry = UI_CUES[name];
  if (!entry || typeof window === "undefined") return null;
  if (!howls.has(name)) {
    howls.set(
      name,
      import("howler").then(
        ({ Howl }) => new Howl({ src: [entry.src], volume: entry.volume, format: ["mp3"], preload: true })
      )
    );
  }
  return howls.get(name);
}

export function playUiCue(name) {
  if (!UI_CUES[name] || isAudioMuted()) return;
  loadUiCue(name)
    ?.then((howl) => howl.play())
    .catch(() => {
      /* Best-effort. */
    });
}
