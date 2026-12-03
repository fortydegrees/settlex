"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import { readBrowserStorage } from "../../lib/client/browserStorage";

// Press and release sounds for heavy-weight buttons (interaction grammar,
// "Press"; docs/agent/DESIGN_SYSTEM.md). Each file is a Button Sounds sprite:
// sample n's press starts at n seconds and its release 200ms later
// (docs/third-party-notices.md). A random sample and a slight pitch change on
// every press keep repeated presses from sounding mechanical.
export const PRESS_SOUNDS = {
  "low-thumps": { src: "/sounds/button-sounds/low-thumps.mp3", samples: 6, volume: 0.5 },
  "hi75-soft": { src: "/sounds/button-sounds/hi75-soft.mp3", samples: 7, volume: 0.4 },
};

export const PRESS_PITCH_VARIATION = 0.1;

const PRESS_LENGTH_MS = 190;
const RELEASE_OFFSET_MS = 200;
const RELEASE_LENGTH_MS = 790;
const AUDIO_MUTE_STORAGE_KEY = "settlehex:audioMuted";

export function buildPressSprite(samples) {
  const sprite = {};
  for (let n = 1; n <= samples; n += 1) {
    sprite[`down${n}`] = [n * 1000, PRESS_LENGTH_MS];
    sprite[`up${n}`] = [n * 1000 + RELEASE_OFFSET_MS, RELEASE_LENGTH_MS];
  }
  return sprite;
}

// 1-based sample number, never the one just played when there is a choice.
export function pickPressSample(count, previous = null, random = Math.random) {
  if (count <= 1) return 1;
  const pool = previous != null && previous >= 1 && previous <= count ? count - 1 : count;
  let sample = 1 + Math.floor(random() * pool);
  if (pool < count && sample >= previous) sample += 1;
  return sample;
}

export function pickPressRate(variation = PRESS_PITCH_VARIATION, random = Math.random) {
  return 1 - variation + random() * variation * 2;
}

const howls = new Map();
const lastSamples = new Map();

function isAudioMuted() {
  if (typeof window === "undefined") return true;
  try {
    return readBrowserStorage(window.localStorage, AUDIO_MUTE_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

export function loadPressSound(name) {
  const entry = PRESS_SOUNDS[name];
  if (!entry || typeof window === "undefined") return null;
  if (!howls.has(name)) {
    howls.set(
      name,
      import("howler").then(
        ({ Howl }) =>
          new Howl({
            src: [entry.src],
            sprite: buildPressSprite(entry.samples),
            volume: entry.volume,
            format: ["mp3"],
          })
      )
    );
  }
  return howls.get(name);
}

export function playPressSound(name, phase = "press") {
  const entry = PRESS_SOUNDS[name];
  if (!entry || isAudioMuted()) return;
  const key = `${name}:${phase}`;
  const sample = pickPressSample(entry.samples, lastSamples.get(key));
  lastSamples.set(key, sample);
  loadPressSound(name)
    ?.then((howl) => {
      const id = howl.play(`${phase === "press" ? "down" : "up"}${sample}`);
      howl.rate(pickPressRate(), id);
    })
    .catch(() => {
      /* Sound is best-effort; a button never waits on it. */
    });
}

const isActivationKey = (event) => event.key === " " || event.key === "Enter";

// Handlers for a heavy button. The release follows the pointer anywhere on the
// page, like a physical button springing back, and still plays if the button
// disables itself in between (End turn does).
export function usePressSound(name, { enabled = true } = {}) {
  const keyHeldRef = useRef(false);

  useEffect(() => {
    if (enabled && !isAudioMuted()) loadPressSound(name);
  }, [enabled, name]);

  const onPointerDown = useCallback(
    (event) => {
      if (!enabled || (event.pointerType === "mouse" && event.button !== 0)) return;
      playPressSound(name, "press");
      const release = () => {
        window.removeEventListener("pointerup", release);
        window.removeEventListener("pointercancel", release);
        playPressSound(name, "release");
      };
      window.addEventListener("pointerup", release);
      window.addEventListener("pointercancel", release);
    },
    [enabled, name]
  );

  const onKeyDown = useCallback(
    (event) => {
      if (!enabled || event.repeat || !isActivationKey(event) || keyHeldRef.current) return;
      keyHeldRef.current = true;
      playPressSound(name, "press");
    },
    [enabled, name]
  );

  const onKeyUp = useCallback(
    (event) => {
      if (!keyHeldRef.current || !isActivationKey(event)) return;
      keyHeldRef.current = false;
      playPressSound(name, "release");
    },
    [name]
  );

  return useMemo(() => ({ onPointerDown, onKeyDown, onKeyUp }), [onPointerDown, onKeyDown, onKeyUp]);
}
