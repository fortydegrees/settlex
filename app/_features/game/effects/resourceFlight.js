import { gsap } from "gsap";
import { handleThemeImageError } from "../../theme/themes";
import { isKnownResource, resourceArtwork } from "../cards/resourceArtwork";

function paintResource(img, resource, themeId, resourceDisplay) {
  const art = resourceArtwork(resource, themeId, resourceDisplay);
  delete img.dataset.themeFallbackApplied;
  img.onerror = event => handleThemeImageError(event, art.fallback);
  img.src = art.src;
}

export function createResourceImage({ resource, themeId, resourceDisplay }) {
  const img = document.createElement("img");
  paintResource(img, resource, themeId, resourceDisplay);
  img.alt = "";
  img.draggable = false;
  return img;
}

// The effects layer outlives individual runners. A steal can still be waiting
// for the robber to land when the player changes the display preference.
export function syncResourceFlightDisplay(layer, resourceDisplay, themeId) {
  if (!layer) return;
  layer.dataset.resourceDisplay = resourceDisplay;
  for (const img of layer.querySelectorAll("img[data-resource-flight]")) {
    paintResource(img, img.dataset.resourceFlight, themeId, resourceDisplay);
  }
}

export function createResourceFlight({ layer, resource, themeId, resourceDisplay, size, className = "pointer-events-none drop-shadow-lg" }) {
  const el = document.createElement("div");
  el.className = className;
  el.style.position = "absolute";
  el.style.pointerEvents = "none";
  el.style.width = `${size.width}px`;
  el.style.height = `${size.height}px`;
  const img = createResourceImage({ resource, themeId, resourceDisplay: layer.dataset?.resourceDisplay ?? resourceDisplay });
  if (isKnownResource(resource)) img.dataset.resourceFlight = resource;
  Object.assign(img.style, { display: "block", width: "100%", height: "100%", objectFit: "contain" });
  el.appendChild(img);
  return el;
}

// Allocate once per flight, outside the frame callback that follows its target.
export function createArrivalCounter() {
  const counts = new Map();
  return (playerId, resource) => {
    const key = `${playerId}-${resource}`;
    const index = counts.get(key) ?? 0;
    counts.set(key, index + 1);
    return index;
  };
}

// Use the next reserved space on arrival and the last held card on departure.
// Icon controls have just one image. Never search inside a masked hand.
export function resourceFaceAnchor(slot, arrival = 0) {
  return slot?.querySelector?.(`[data-resource-arrival="${arrival}"]`) ??
    slot?.querySelector?.("[data-resource-anchor]") ?? slot?.querySelector?.("img") ?? slot;
}

export function resourceAnchor(playerId, resource, lookup, arrival) {
  const find = id => lookup?.(id) ?? document.getElementById(id);
  if (isKnownResource(resource)) {
    const slot = find(`p${playerId}-${resource}`);
    if (slot) return resourceFaceAnchor(slot, arrival);
  }
  return find(`p${playerId}-resources`);
}

// Local hands expose a face or a reserved space. The opponent exposes
// only the public front of the stack. Never fit a flight to the entire rail.
export function resourceLanding(anchor, display, flightWidth) {
  const localCard = anchor?.dataset?.resourceArrival != null || anchor?.dataset?.resourceAnchor != null;
  const card = localCard ? anchor : display === "cards" ? anchor?.querySelector?.("[data-stack-front]") : null;
  const rect = (card || anchor)?.getBoundingClientRect?.();
  if (!rect) return null;
  const fit = card && rect.width > 0 && rect.height > 0;
  return { rect, scale: fit ? rect.width / flightWidth : undefined };
}

// A newly occupied slot, a closing drawer or a viewport change can move
// the destination between launch and landing. Keep the original easing.
export function followResourceTarget(el, from, destination, fallback, startScale) {
  const setX = gsap.quickSetter(el, "x", "px");
  const setY = gsap.quickSetter(el, "y", "px");
  // CSSPlugin maps "scale" to two properties. quickSetter needs each axis.
  const scaleX = startScale != null && gsap.quickSetter(el, "scaleX");
  const scaleY = startScale != null && gsap.quickSetter(el, "scaleY");
  return function updateFlight() {
    const to = destination() ?? fallback;
    setX(from.x + (to.x - from.x) * this.ratio);
    setY(from.y + (to.y - from.y) * this.ratio);
    if (scaleX) {
      const scale = startScale + (to.scale - startScale) * this.ratio;
      scaleX(scale);
      scaleY(scale);
    }
  };
}
