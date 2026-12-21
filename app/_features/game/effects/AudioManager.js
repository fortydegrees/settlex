import { Howl, Howler } from "howler";
import { soundUrl } from "../../../../lib/client/audio.js";
import { DEFAULT_THEME } from "./soundThemes";

const createHowl = (src, entry) => new Howl({
  src: [soundUrl(src)],
  volume: entry.volume ?? 1,
  format: entry.format
});

// A browser can suspend Web Audio independently of Howler's idle timer,
// even after its one-time unlock. Retry on the next gesture if blocked.
async function resumeContext() {
  const context = Howler.ctx;
  if (context?.state !== "suspended" && context?.state !== "interrupted") return;
  try {
    await context.resume();
  } catch {
    // A refused resume must not interrupt the move or disable later retries.
  }
}

// Decode during matchmaking. Fetching the file alone still left the first
// pluck a beat late. The live manager takes ownership on first playback.
let primedStart = null;
export function primeGameStartSound() {
  if (!primedStart) {
    const entry = DEFAULT_THEME["game:start"];
    const sound = createHowl(entry.src, entry);
    primedStart = sound;
    sound.once("loaderror", () => {
      if (primedStart !== sound) return;
      primedStart = null;
      sound.unload();
    });
  }
  // The first Howl can create or replace the context.
  resumeContext();
}

export function createAudioManager({ bus, theme = DEFAULT_THEME, soundOverrides, settings = {} } = {}) {
  // Replace whole cue entries; omitted cues retain the selected base map.
  // null explicitly silences a cue. Asset load failures do not retry a default.
  const sounds = soundOverrides ? { ...theme, ...soundOverrides } : theme;
  const variantHowls = new Map();
  const variantState = new Map();
  const pendingTimeouts = new Set();
  let unlocked = false;
  let muted = Boolean(settings.muted);
  let lastPlay = null;
  let destroyed = false;

  const getVariantHowl = (src, entry) => {
    if (!src || muted || destroyed) return null;
    if (!variantHowls.has(src)) {
      if (primedStart && entry === DEFAULT_THEME["game:start"]) {
        variantHowls.set(src, primedStart);
        primedStart = null;
      } else {
        variantHowls.set(src, createHowl(src, entry));
      }
    }
    return variantHowls.get(src);
  };

  const shuffleIndices = (indices) => {
    for (let i = indices.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }
  };

  const drawVariantIndex = (cueName, entry) => {
    const variants = entry.variants ?? [];
    if (!variants.length) return null;

    let state = variantState.get(cueName);
    if (!state || state.bag.length === 0) {
      const bag = variants.map((_, index) => index);
      if (entry.shuffle) shuffleIndices(bag);
      if (state?.lastIndex != null && bag.length > 1 && bag[0] === state.lastIndex) {
        [bag[0], bag[bag.length - 1]] = [bag[bag.length - 1], bag[0]];
      }
      state = { bag, lastIndex: state?.lastIndex ?? null };
      variantState.set(cueName, state);
    }

    const nextIndex = state.bag.shift();
    state.lastIndex = nextIndex;
    return nextIndex;
  };

  const drawVariantIndices = (cueName, entry) => {
    const variants = entry.variants ?? [];
    if (!variants.length) return [];

    const requestedLayers = Number(entry.layers) || 1;
    const layerCount = Math.max(1, Math.min(variants.length, requestedLayers));
    const indices = [];

    while (indices.length < layerCount) {
      const nextIndex = drawVariantIndex(cueName, entry);
      if (nextIndex == null || indices.includes(nextIndex)) continue;
      indices.push(nextIndex);
    }

    return indices;
  };

  const resolvePlayback = (entry, sequenceIndex) => {
    const { randomize, sequence } = entry;
    const step = sequenceIndex == null ? null : sequence?.[Math.min(sequenceIndex, sequence.length - 1)];
    let rate = step?.rate ?? 1;
    let volume = (entry.volume ?? 1) * (step?.gain ?? 1);
    let hasRate = Boolean(sequence?.length);
    if (Array.isArray(randomize?.rate) && randomize.rate.length === 2) {
      const [minRate, maxRate] = randomize.rate;
      rate *= minRate + Math.random() * (maxRate - minRate);
      hasRate = true;
    }

    if (Array.isArray(randomize?.volume) && randomize.volume.length === 2) {
      const [minVolume, maxVolume] = randomize.volume;
      volume *= minVolume + Math.random() * (maxVolume - minVolume);
    }

    // At lower rates trim a little silence to keep successive peaks on beat.
    const startMs = entry.startMs ?? Math.max(0, (entry.peakMs ?? 0) * (1 - rate));
    return { rate, volume, hasRate, startMs };
  };

  const applyPlayback = (howl, soundId, resolved) => {
    if (!howl || soundId == null || !resolved) return;
    if (resolved.hasRate) {
      howl.rate(resolved.rate, soundId);
    }
    // A recording can serve several cues, each mixed at its own level.
    if (resolved.volume != null) {
      howl.volume(resolved.volume, soundId);
    }
    if (resolved.startMs > 0) howl.seek(resolved.startMs / 1000, soundId);
  };

  const getLayerDelayMs = (entry, layerIndex) => {
    if (layerIndex === 0) return 0;

    const layerDelayMs = entry.layerDelayMs;
    if (typeof layerDelayMs === "number") {
      return Math.max(0, layerDelayMs);
    }

    if (Array.isArray(layerDelayMs) && layerDelayMs.length === 2) {
      const [minDelay, maxDelay] = layerDelayMs;
      const delay = minDelay + Math.random() * (maxDelay - minDelay);
      return Math.max(0, Math.round(delay));
    }

    return 0;
  };

  const getDurationMs = (entry, src, playback) => {
    if (!src) return null;
    const durationMs = entry.durationMsBySrc?.[src] ?? null;
    if (durationMs == null) return null;
    return Math.max(0, Math.round((durationMs - playback.startMs) / (playback.rate || 1)));
  };

  const createPlannedLayer = ({ src, entry, delayMs = 0, sequenceIndex }) => {
    const randomize = resolvePlayback(entry, sequenceIndex);
    const durationMs = getDurationMs(entry, src, randomize);
    const startDelayPortion = Number(entry.startDelayPortion);
    const startDelayMs =
      Number.isFinite(startDelayPortion) && durationMs != null
        ? Math.max(0, Math.round(durationMs * startDelayPortion))
        : 0;
    const timelineDelayMs = delayMs + startDelayMs;
    const impactLeadPortion = Number(entry.impactLeadPortion);
    const impactLeadMs =
      Number.isFinite(impactLeadPortion) && durationMs != null
        ? Math.max(0, Math.round(durationMs * impactLeadPortion))
        : 0;

    return {
      src,
      delayMs: timelineDelayMs + impactLeadMs,
      timelineDelayMs,
      durationMs,
      impactLeadMs,
      randomize
    };
  };

  const planCue = (cueName, sequenceIndex) => {
    const entry = sounds[cueName];
    if (!entry) return null;

    const plan = {
      cueName,
      leadIn: null,
      layers: [],
      mainStartMs: 0,
      totalDurationMs: null
    };

    if (entry.leadIn) {
      const leadInEntry = entry.leadIn;
      let leadInSrc = null;
      if (leadInEntry.variants?.length) {
        const indices = drawVariantIndices(`${cueName}:leadIn`, leadInEntry);
        const leadIndex = indices[0];
        if (leadIndex != null) {
          leadInSrc = leadInEntry.variants[leadIndex];
        }
      } else if (leadInEntry.src) {
        leadInSrc = leadInEntry.src;
      }

      if (leadInSrc) {
        plan.leadIn = createPlannedLayer({
          src: leadInSrc,
          entry: leadInEntry
        });
        plan.leadIn.overlapMs = Math.max(0, leadInEntry.overlapMs ?? 0);
        plan.leadIn.timelineLeadMs = Math.max(0, leadInEntry.timelineLeadMs ?? 0);
        plan.mainStartMs =
          plan.leadIn.durationMs != null
            ? Math.max(0, plan.leadIn.durationMs - plan.leadIn.overlapMs)
            : null;
      }
    }

    if (entry.variants?.length) {
      const indices = drawVariantIndices(cueName, entry);
      plan.layers = indices.map((index, layerIndex) =>
        createPlannedLayer({
          src: entry.variants[index],
          entry,
          sequenceIndex,
          delayMs: getLayerDelayMs(entry, layerIndex)
        })
      );
    } else if (entry.src) {
      plan.layers = [createPlannedLayer({ src: entry.src, entry, sequenceIndex })];
    }

    const layerEndTimes = plan.layers
      .map((layer) => {
        if (layer.durationMs == null) return null;
        return (plan.mainStartMs ?? 0) + layer.delayMs + layer.durationMs;
      })
      .filter((value) => value != null);

    if (layerEndTimes.length) {
      plan.totalDurationMs = Math.max(...layerEndTimes);
    }

    return plan;
  };

  const playHowl = (howl, delayMs = 0, resolvedRandomize = null, onPlay = null) => {
    if (!howl) return;
    const runPlay = () => {
      if (destroyed) return;
      const soundId = howl.play();
      applyPlayback(howl, soundId, resolvedRandomize);
      onPlay?.({ howl, soundId, applied: resolvedRandomize });
    };

    if (!delayMs) {
      runPlay();
      return;
    }

    const timeoutId = setTimeout(() => {
      pendingTimeouts.delete(timeoutId);
      runPlay();
    }, delayMs);
    pendingTimeouts.add(timeoutId);
  };

  const scheduleCallback = (delayMs, callback) => {
    const timeoutId = setTimeout(() => {
      pendingTimeouts.delete(timeoutId);
      if (destroyed) return;
      callback?.();
    }, delayMs);
    pendingTimeouts.add(timeoutId);
  };

  const playMainLayers = (entry, plan, onComplete, onPlaybackStart) => {
    let remaining = plan.layers.length;
    if (!remaining) onComplete?.();
    plan.layers.forEach((layer, index) => {
      const howl = getVariantHowl(layer.src, entry);
      if (!howl) {
        remaining -= 1;
        if (!remaining) onComplete?.();
        return;
      }
      const trackStart = index === 0 && onPlaybackStart;
      playHowl(howl, layer.delayMs, layer.randomize, onComplete || trackStart ? ({ soundId }) => {
        // play() can queue a cold asset. Only the play event means the
        // sound has actually started, and its callback is asynchronous.
        if (trackStart) howl.once("play", () => {
          if (destroyed) return;
          const elapsed = howl.seek(soundId);
          onPlaybackStart(Number.isFinite(elapsed) ? elapsed * 1000 : 0);
        }, soundId);
        if (!onComplete) return;
        let finished = false;
        const finish = () => {
          if (finished) return;
          finished = true;
          howl.off?.("end", finish, soundId);
          howl.off?.("playerror", finish, soundId);
          howl.off?.("loaderror", finish);
          remaining -= 1;
          if (!remaining && !destroyed) onComplete();
        };
        howl.once("end", finish, soundId);
        howl.once("playerror", finish, soundId);
        howl.once("loaderror", finish);
      } : null);
    });
  };

  const playLeadIn = (cueName, entry, plan, onEnd) => {
    if (!plan.leadIn) {
      onEnd?.();
      return;
    }

    const howl = getVariantHowl(plan.leadIn.src, entry.leadIn);
    if (!howl) {
      onEnd?.();
      return;
    }

    playHowl(howl, 0, plan.leadIn.randomize, ({ howl: activeHowl, soundId }) => {
      if (plan.mainStartMs != null) {
        scheduleCallback(plan.mainStartMs, onEnd);
        return;
      }

      if (typeof activeHowl.once === "function") {
        activeHowl.once(
          "end",
          () => {
            if (destroyed) return;
            onEnd?.();
          },
          soundId
        );
        return;
      }

      onEnd?.();
    });
  };

  const play = ({ name: cueName, plan: providedPlan, onComplete, onPlaybackStart, sequenceIndex }) => {
    if (destroyed) return;
    if (muted || !unlocked) {
      onComplete?.();
      return;
    }
    const entry = sounds[cueName];
    if (!entry) {
      onComplete?.();
      return;
    }
    const plan = providedPlan ?? planCue(cueName, sequenceIndex);
    if (!plan) {
      onComplete?.();
      return;
    }
    lastPlay = cueName;

    if (plan.leadIn) {
      playLeadIn(cueName, entry, plan, () => playMainLayers(entry, plan, onComplete, onPlaybackStart));
      return;
    }

    playMainLayers(entry, plan, onComplete, onPlaybackStart);
  };

  const resume = () => {
    if (unlocked && !muted && !destroyed) resumeContext();
  };

  const unlock = () => {
    unlocked = true;
    resume();
  };

  const preload = () => {
    if (muted || destroyed) return;
    const preloadEntry = (entry) => {
      if (!entry || entry.preload === false) return;
      if (entry.leadIn) preloadEntry(entry.leadIn);
      if (entry.src) getVariantHowl(entry.src, entry);
      entry.variants?.forEach((src) => getVariantHowl(src, entry));
    };

    Object.values(sounds).forEach(preloadEntry);
  };

  const unsubscribe = bus?.on("cue", (event) => {
    if (event.payload?.name) play(event.payload);
  });

  return {
    planCue,
    preload,
    prepareCue: name => {
      const entry = sounds[name];
      if (unlocked && entry?.src) getVariantHowl(entry.src, entry);
    },
    setMuted: (value) => {
      muted = value;
      resume();
    },
    unlock,
    resume,
    destroy: () => {
      destroyed = true;
      pendingTimeouts.forEach((timeoutId) => clearTimeout(timeoutId));
      pendingTimeouts.clear();
      unsubscribe?.();
      variantHowls.forEach((howl) => howl.unload?.());
      variantHowls.clear();
      variantState.clear();
    },
    _debugLastPlay: () => lastPlay
  };
}
