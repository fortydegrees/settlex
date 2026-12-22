import { SQRT3, getNodeDelta, tilePixelVector } from "../../game/board/coordinates";
import { buildRenderMaps } from "../../game/board/renderMaps";
import { TileTypes } from "../../theme/gameAssets";
import { corners, roadsFrom, tiles, topology, turnEdges } from "./opening";

// Keep the actual board layers in one coordinate system through pinch and rotation.
export const W = 724;
export const H = 644;
export const radius = 64;
export const center = [W / 2, H / 2];
export const { nodeRenderById, edgeRenderById } = buildRenderMaps(tiles);
export const spots = corners.map((id) => {
  const { tile_coordinate, direction } = nodeRenderById[id];
  const [x, y] = tilePixelVector(tile_coordinate, radius, ...center);
  const [dx, dy] = getNodeDelta(direction, SQRT3 * radius, 2 * radius);
  const land = tiles.filter(t => t.type === TileTypes.LAND && Object.values(t.tile.nodes).includes(id));
  return { id, x: x + dx, y: y + dy, land: land.map(t => t.tile) };
});

export const spotAt = id => spots.find(s => s.id === id);

// A turn road can be attached at either end, so target its centre.
export const turnRoads = turnEdges.map(id => {
  const [a, b] = topology.edgeNodes[id].map(spotAt);
  return { id, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
});

export function roadTargets(node) {
  const start = spotAt(node);
  return roadsFrom(node).map(id => {
    const end = spotAt(topology.edgeNodes[id].find(n => n !== node));
    const dx = end.x - start.x, dy = end.y - start.y;
    // Aim towards the far end, giving thumbs more room between directions.
    return { id, x: start.x + dx * .76, y: start.y + dy * .76 };
  });
}

export function closestTarget(targets, point, scale, origin) {
  const distance = t => Math.hypot(t.x - point.x, t.y - point.y);
  if (origin && distance(origin) < radius * .32) return;
  const closest = targets.reduce((best, t) => !best || distance(t) < distance(best) ? t : best, null);
  if (closest && distance(closest) * scale <= Math.max(22, radius * scale * .49)) return closest.id;
}

export const home = { zoom: 1, x: 0, y: 0 };
export const fit = (width, height) => Math.min(width / W, height / H);
export const clamp = (n, max) => Math.max(-max, Math.min(n, max));

// Even a fully visible island can be moved towards either thumb. At the
// limit, at least 70% of the smaller of the board and viewport stays visible.
function panRange(board, viewport) {
  return (board + viewport) / 2 - Math.min(board, viewport) * .7;
}

export function zoomAt(view, from, to, zoom, width, height) {
  const next = Math.max(1, Math.min(3, zoom));
  const ratio = next / view.zoom;
  const scale = fit(width, height) * next;
  return {
    zoom: next,
    x: clamp(to.x - (from.x - view.x) * ratio, panRange(W * scale, width)),
    y: clamp(to.y - (from.y - view.y) * ratio, panRange(H * scale, height)),
  };
}

export function toggleZoomAt(view, point, width, height) {
  return view.zoom > 1 ? home : zoomAt(view, point, point, 2, width, height);
}

export function focusOn(node, width, height) {
  const focus = spotAt(node);
  const scale = fit(width, height);
  const center = { x: 0, y: 0 };
  const from = focus ? { x: (focus.x - W / 2) * scale, y: (focus.y - H / 2) * scale } : center;
  return zoomAt(home, from, center, 1.85, width, height);
}

// Prefer the first free space near the piece. On a very small board choose
// the gap that leaves the most room to tap an alternate corner or road.
export function checkPosition(chosen, targets, origin, frame) {
  if (!chosen) return null;
  const { width, height, scale } = frame;
  const project = t => ({ x: frame.left + t.x * scale, y: frame.top + t.y * scale });
  const { x, y } = project(chosen);
  if (x < 0 || y < 0 || x > width || y > height) return null;
  const avoid = (origin ? [...targets, origin] : targets).map(project);
  let best = null, clearance = 0;
  for (const gap of [54, 68, 84, 100]) {
    for (let i = 0; i < 24; i++) {
      const angle = (i - 2) * Math.PI / 12;
      const left = x + Math.cos(angle) * gap, top = y + Math.sin(angle) * gap;
      if (left < 28 || left > width - 28 || top < 28 || top > height - 28) continue;
      const space = Math.min(...avoid.map(t => Math.hypot(left - t.x, top - t.y)));
      if (space > clearance) {
        best = { left, top };
        clearance = space;
        if (space >= 46) return best;
      }
    }
  }
  return best;
}
