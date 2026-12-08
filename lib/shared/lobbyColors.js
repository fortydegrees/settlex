import { PLAYER_COLOR_OPTIONS, normalizePlayerColorId } from "../../app/_features/theme/playerColors.js";
import { colorsConflict } from "../../app/_features/theme/playerColorsInGame.js";

// Lobby picks use the base colour shared by the swatch and the board-piece art.
const MIN_SEAT_COLOR_DISTANCE = 0.12;

// These pairs clear the base-colour distance but read alike on shaded settlements
// and thin roads. Each entry is a pair, so a shared neighbour does not imply a clash.
const BOARD_PIECE_CLASHES = [
  ["red", "maroon"],
  ["white", "silver"],
  ["brown", "orange"],
  ["brown", "tan"],
  ["brown", "gold"],
  ["green", "lime"],
  ["sky", "teal"],
  ["magenta", "coral"],
];

// Linear sRGB to Oklab, https://bottosson.github.io/posts/oklab/#converting-from-linear-srgb-to-oklab
function swatchToOklab(hex) {
  const linearChannel = (offset) => {
    const value = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  const r = linearChannel(1), g = linearChannel(3), b = linearChannel(5);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return {
    lightness: 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
  };
}

const palette = new Map(PLAYER_COLOR_OPTIONS.map(({ id, nameHex }) => [id, swatchToOklab(nameHex)]));

export function lobbyColorsConflict(leftId, rightId) {
  if (colorsConflict(leftId, rightId)) return true;
  const leftColor = normalizePlayerColorId(leftId);
  const rightColor = normalizePlayerColorId(rightId);
  if (BOARD_PIECE_CLASHES.some((pair) => pair.includes(leftColor) && pair.includes(rightColor))) return true;
  const left = palette.get(leftColor);
  const right = palette.get(rightColor);
  if (!left || !right) return false;
  return Math.hypot(left.lightness - right.lightness, left.a - right.a, left.b - right.b) < MIN_SEAT_COLOR_DISTANCE;
}
