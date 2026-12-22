import { getBoardLayout } from "../board/boardLayout";
import { getPortRenderModel } from "../board/portLayout";
import { TileTypes } from "../../theme/gameAssets";
import {
  LEFT_META_RAIL_DESKTOP_DEFAULT_WIDTH, LEFT_META_RAIL_DESKTOP_MIN_WIDTH, LEFT_META_RAIL_DESKTOP_MAX_WIDTH,
} from "./leftMetaRailPreferences";

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const NARROW_FEED_WIDTH = 250;

// Panning or zooming during a turn must not move the UI.
function restingLeftEdge({ width, height }, tiles) {
  const { size, center } = getBoardLayout({ width, height });
  // Allow for the five hexes across the centre, the coast and any outer port.
  let left = center[0] - 2.75 * Math.sqrt(3) * size;
  for (const { type, coordinate, tile } of tiles) {
    if (type !== TileTypes.PORT) continue;
    const { marker } = getPortRenderModel({ coordinate, size, boardCenter: center, direction: tile.direction });
    left = Math.min(left, marker.left);
  }
  return left;
}

// Until the minimum feed fits, shift the board right. An inset moves the
// centre by half its width. Reserving a full rail also constrains the scale
// on very tall screens. Opening and closing panels leaves the camera alone.
export function desktopDuelInset(viewport, tiles = [], rem = 16) {
  const rail = NARROW_FEED_WIDTH + 2 * rem;
  return clamp(2 * (rail - restingLeftEdge(viewport, tiles)), 0, rail);
}

export function desktopFeedWidths({ width, height, feedTop = Infinity, overlay }, tiles = [], rem = 16, hudScale = 1) {
  // Floating feeds can use the normal reading width. Even at the end of
  // a drag, leave the middle of the board clear for panning.
  if (overlay) {
    const min = LEFT_META_RAIL_DESKTOP_MIN_WIDTH;
    const max = clamp(Math.floor(width / 2 - 2 * rem), min, LEFT_META_RAIL_DESKTOP_MAX_WIDTH);
    return { min, max, automatic: Math.min(LEFT_META_RAIL_DESKTOP_DEFAULT_WIDTH, max) };
  }
  // A high feed can reach the centred 25rem opponent panel before it
  // reaches the coast. Leave the player's saved width intact for later.
  const opponentLeft = feedTop < 8 * rem ? width / 2 - 12.5 * rem : Infinity;
  const left = Math.min(opponentLeft, restingLeftEdge({ width, height }, tiles));
  // Only a tight board can force the old compact width. Don't let a drag
  // or saved preference make the transcript this narrow on a bigger screen.
  const max = clamp(Math.floor(left - 2 * rem), NARROW_FEED_WIDTH, LEFT_META_RAIL_DESKTOP_MAX_WIDTH);
  const min = Math.min(LEFT_META_RAIL_DESKTOP_MIN_WIDTH, max);
  // Larger tables can show longer messages at the same type scale.
  const automatic = Math.round(clamp(width * 0.2245, 16 * rem, (22 + 3 * (hudScale - 1)) * rem));
  return { min, max, automatic: clamp(automatic, min, max) };
}

export function desktopFeedWidth(prefs, widths) {
  return prefs.customWidth ? clamp(prefs.panelWidth, widths.min, widths.max) : widths.automatic;
}

// Store user heights as fractions of available space so the split survives
// a change of window size. The closed tiles never join a split.
export function desktopFeedLayout({ openPanels, panelHeights }, height, rem = 16, limit = height, hudScale = 1) {
  const logOpen = openPanels.includes("log");
  const chatOpen = openPanels.includes("chat");
  const tile = Math.round(3 * rem);
  const gap = logOpen ? rem : Math.round(0.625 * rem);
  const room = Math.max(2 * tile, Math.floor(height - rem));
  // Widening toward the resource bar only caps panels that would touch
  // it. Saved height fractions still refer to the same vertical space.
  const available = clamp(Math.floor(limit - rem), 2 * tile, room);
  const min = Math.min(Math.round(8.75 * rem), Math.floor(available / 2));
  const preferred = (id, fallback) =>
    Math.round(panelHeights[id] == null ? fallback : panelHeights[id] * room);

  // Give a five-line chat its space on shorter screens. A deliberately
  // enlarged log can still take everything down to the minimum chat height.
  const chatDefault = Math.round(12.75 * rem);
  const logDefault = Math.min((18.5 + 6 * (hudScale - 1)) * rem, available - (chatOpen ? chatDefault : tile));
  const log = logOpen
    ? clamp(preferred("log", logDefault), min, available - (chatOpen ? min : tile))
    : tile;
  const chat = chatOpen ? clamp(preferred("chat", chatDefault), min, available - log) : tile;
  const split = logOpen && chatOpen ? {
    id: "split", value: log, top: log, min, max: available - min,
  } : null;
  const lower = chatOpen
    ? { id: "chat", value: chat, top: log + gap + chat, min, max: available - log }
    : logOpen ? { id: "log", value: log, top: log, min, max: available - tile } : null;
  const chatConstrained = chat < preferred("chat", chatDefault);
  return { room, log, chat, gap, split, lower, chatConstrained };
}

export function resizeDesktopFeed(heights, layout, edge, value) {
  const { room, log, chat } = layout;
  const next = { ...heights };
  if (value == null) {
    if (edge.id === "split") return {};
    delete next[edge.id];
    return next;
  }
  const pixels = clamp(Math.round(value), edge.min, edge.max);
  if (edge.id === "split") {
    // Shrink chat first, then push it down at its minimum height.
    return { log: pixels / room, chat: Math.max(edge.min, log + chat - pixels) / room };
  }
  next[edge.id] = pixels / room;
  return next;
}

export function toggleDesktopFeed(prefs, layout, id) {
  const { openPanels, panelHeights } = prefs;
  const closing = openPanels.includes(id);
  const next = {
    ...prefs,
    openPanels: closing ? openPanels.filter((key) => key !== id) : [...openPanels, id],
  };
  // A very tall log may have squeezed chat below its preferred height.
  // Folding it should move chat up without stretching the conversation.
  if (id === "log" && layout.split && layout.chatConstrained) {
    next.panelHeights = { ...panelHeights, chat: layout.chat / layout.room };
  }
  return next;
}
