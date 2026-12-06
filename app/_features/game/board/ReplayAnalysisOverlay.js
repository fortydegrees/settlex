import React from "react";
import { getNodeDelta, SQRT3, tilePixelVector } from "./coordinates";

// SettleGraph's read of a replay position, drawn over the existing board:
// settlement spots sized by the bot's probability, robber tiles tinted, its
// top three choices numbered and the move actually played ringed. Display
// only: it never takes pointer input, so the board behaves as before.
// The view comes from app/_features/replay/settleGraphAnalysisView.js.

const INK = "var(--settlehex-ui-text-primary)";
const ON_INK = "var(--settlehex-ui-text-hud-on-glass)";
const PLAYED = "var(--settlehex-ui-chart-cursor)";

const percent = (p) => (p >= 0.995 ? "99%" : p < 0.01 ? "<1%" : `${Math.round(p * 100)}%`);

function hexPoints(x, y, size) {
  const w = (SQRT3 * size) / 2;
  return [[x, y - size], [x + w, y - size / 2], [x + w, y + size / 2], [x, y + size], [x - w, y + size / 2], [x - w, y - size / 2]]
    .map((point) => point.join(","))
    .join(" ");
}

export function ReplayAnalysisOverlay({ overlay, tiles, nodeRenderById, center, size }) {
  if (!overlay) return null;
  const [centerX, centerY] = center;
  const w = SQRT3 * size;
  const h = 2 * size;
  const nodePoint = (nodeId) => {
    const node = nodeRenderById[String(nodeId)];
    if (!node) return null;
    const [tileX, tileY] = tilePixelVector(node.tile_coordinate, size, centerX, centerY);
    const [deltaX, deltaY] = getNodeDelta(node.direction, w, h);
    return [tileX + deltaX, tileY + deltaY];
  };
  const tileCoordinate = new Map(
    (tiles ?? []).filter((entry) => entry?.type === "Land").map((entry) => [String(entry.tile.id), entry.coordinate])
  );
  const tilePoint = (tileId) => {
    const coordinate = tileCoordinate.get(String(tileId));
    return coordinate ? tilePixelVector(coordinate, size, centerX, centerY) : null;
  };
  const edgePoints = (edgeId) => {
    const ends = String(edgeId).split(",").map(nodePoint);
    return ends.length === 2 && ends.every(Boolean) ? ends : null;
  };
  const anchorOf = ({ nodes = [], edges = [], tiles: tileIds = [] }) => {
    if (nodes.length) return nodePoint(nodes[0]);
    if (edges.length) {
      const ends = edgePoints(edges[0]);
      return ends && [(ends[0][0] + ends[1][0]) / 2, (ends[0][1] + ends[1][1]) / 2];
    }
    // Above the number token, which stays readable.
    const point = tileIds.length ? tilePoint(tileIds[0]) : null;
    return point && [point[0], point[1] - size * 0.55];
  };

  const { spots = [], tiles: tileHeat = [], marks = [], played = null, selectedRank = null } = overlay;
  const maxSpot = Math.max(...spots.map(({ p }) => p), 0);
  const maxTile = Math.max(...tileHeat.map(({ p }) => p), 0);
  const dimmed = (rank) => selectedRank != null && rank !== selectedRank;
  const badge = size * 0.17;
  const ring = size * 0.42;

  return (
    <svg
      className="pointer-events-none absolute inset-0 z-20 h-full w-full overflow-visible"
      aria-hidden="true"
      data-replay-analysis-overlay="true"
    >
      {tileHeat.map(({ id, p }) => {
        const point = tilePoint(id);
        if (!point) return null;
        return (
          <g key={`tile-${id}`} opacity={selectedRank != null ? 0.45 : 1}>
            <polygon points={hexPoints(point[0], point[1], size * 0.96)} fill={INK} fillOpacity={0.04 + 0.26 * (p / maxTile)} />
            <text x={point[0]} y={point[1] + size * 0.62} textAnchor="middle" className="type-chart-tick" fill={ON_INK}
              stroke={INK} strokeWidth={3} paintOrder="stroke">{percent(p)}</text>
          </g>
        );
      })}

      {spots.map(({ id, p }) => {
        const point = nodePoint(id);
        if (!point) return null;
        const scale = Math.sqrt(p / maxSpot);
        return (
          <circle key={`spot-${id}`} cx={point[0]} cy={point[1]} r={size * (0.1 + 0.24 * scale)}
            fill={ON_INK} fillOpacity={0.35 + 0.5 * scale} stroke={INK} strokeOpacity={0.55} strokeWidth={1.5}
            opacity={selectedRank != null ? 0.45 : 1} />
        );
      })}

      {marks.map((mark) => (
        <g key={`edges-${mark.rank}`} opacity={dimmed(mark.rank) ? 0.3 : 1}>
          {mark.edges.map((edgeId) => {
            const ends = edgePoints(edgeId);
            return ends ? (
              <line key={edgeId} x1={ends[0][0]} y1={ends[0][1]} x2={ends[1][0]} y2={ends[1][1]}
                stroke={ON_INK} strokeOpacity={0.85} strokeWidth={size * 0.12} strokeLinecap="round" />
            ) : null;
          })}
        </g>
      ))}

      {played ? (
        <g data-analysis-played="true">
          {played.nodes.map((nodeId) => {
            const point = nodePoint(nodeId);
            return point ? <circle key={`played-${nodeId}`} cx={point[0]} cy={point[1]} r={ring} fill="none"
              stroke={PLAYED} strokeWidth={4} strokeDasharray="5 4" /> : null;
          })}
          {played.edges.map((edgeId) => {
            const ends = edgePoints(edgeId);
            return ends ? <line key={`played-${edgeId}`} x1={ends[0][0]} y1={ends[0][1]} x2={ends[1][0]} y2={ends[1][1]}
              stroke={PLAYED} strokeWidth={size * 0.2} strokeOpacity={0.55} strokeLinecap="round" /> : null;
          })}
          {played.tiles.map((tileId) => {
            const point = tilePoint(tileId);
            return point ? <polygon key={`played-${tileId}`} points={hexPoints(point[0], point[1], size * 0.88)} fill="none"
              stroke={PLAYED} strokeWidth={3} strokeDasharray="6 4" /> : null;
          })}
        </g>
      ) : null}

      {marks.map((mark) => {
        const point = anchorOf(mark);
        if (!point) return null;
        const selected = selectedRank === mark.rank;
        return (
          <g key={`mark-${mark.rank}`} opacity={dimmed(mark.rank) ? 0.3 : 1} data-analysis-rank={mark.rank}>
            {selected ? <circle cx={point[0]} cy={point[1]} r={badge + 4} fill="none" stroke={ON_INK} strokeWidth={3} /> : null}
            <circle cx={point[0]} cy={point[1]} r={badge} fill={INK} stroke={ON_INK} strokeWidth={1.5} />
            <text x={point[0]} y={point[1]} dy="0.35em" textAnchor="middle" className="type-chart-tick" fill={ON_INK}>{mark.rank}</text>
          </g>
        );
      })}
    </svg>
  );
}
