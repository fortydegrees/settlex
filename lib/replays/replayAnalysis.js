// Stored post-game SettleGraph analysis, and the view of it a replay uses.
// Shared by the game server (which writes it) and the replay payload (which
// sends it), so both agree on the format.

export const ANALYSIS_FORMAT = "settlehex-analysis";
export const ANALYSIS_VERSION = 1;

const NODE_MOVES = new Set(["placeSettlement", "placeCity"]);
const EDGE_MOVES = new Set(["placeRoad", "placeRoadFromDevCard"]);
const TILE_MOVES = new Set(["moveRobber"]);

const edgeKey = (a, b) => (a < b ? `${a},${b}` : `${b},${a}`);

/**
 * Board ids of one replay's board in another's numbering, matched by tile
 * position and corner. The analysis runs on the game's own board; the compact
 * (notation) replay rebuilds the same board with its own node numbering.
 * Returns null when the two boards differ.
 */
export function mapBoardIds(sourceState, targetState) {
  const land = (state) => (state?.G?.tiles ?? []).filter((entry) => entry?.type === "Land" && entry.tile);
  const source = land(sourceState);
  const target = new Map(land(targetState).map((entry) => [entry.coordinate?.join(","), entry.tile]));
  if (!source.length || source.length !== target.size) return null;
  const nodes = {};
  const tiles = {};
  for (const { coordinate, tile } of source) {
    const match = target.get(coordinate?.join(","));
    if (!match || match.resource !== tile.resource) return null;
    tiles[tile.id] = match.id;
    for (const [corner, node] of Object.entries(tile.nodes ?? {})) {
      const mapped = match.nodes?.[corner];
      if (!Number.isInteger(mapped) || (node in nodes && nodes[node] !== mapped)) return null;
      nodes[node] = mapped;
    }
  }
  return { nodes, tiles };
}

function translateIds(position, { nodes, tiles }) {
  const node = (id) => nodes[id] ?? null;
  const tile = (id) => tiles[id] ?? null;
  const edge = (id) => {
    const [a, b] = String(id).split(",").map(node);
    return a == null || b == null ? null : edgeKey(a, b);
  };
  const move = (step) => {
    const [first, ...rest] = step.args ?? [];
    const mapped = NODE_MOVES.has(step.move) ? node(first)
      : EDGE_MOVES.has(step.move) ? edge(first)
        : TILE_MOVES.has(step.move) ? tile(first)
          : first;
    return step.args?.length ? { ...step, args: [mapped, ...rest] } : step;
  };
  const keys = (entries, map) => entries && Object.fromEntries(Object.entries(entries).map(([id, p]) => [map(id), p]));
  return {
    ...position,
    top: position.top?.map((choice) => ({ ...choice, moves: choice.moves && choice.moves.map(move) })),
    ...(position.spots ? { spots: keys(position.spots, node) } : {}),
    ...(position.tiles ? { tiles: keys(position.tiles, tile) } : {}),
  };
}

/**
 * Key a stored analysis to the frames this replay actually shows. Compact
 * (notation) replays have one frame per logical action and their own node
 * numbering; legacy replays have one frame per native move. A position the
 * chosen frames cannot show is dropped. Returns null when there is nothing
 * usable.
 */
export function selectReplayAnalysis(analysis, sourceKind) {
  if (analysis?.format !== ANALYSIS_FORMAT || analysis.version !== ANALYSIS_VERSION) return null;
  if (!Array.isArray(analysis.positions)) return null;
  const notation = sourceKind === "notation";
  // Without the board map a compact replay would show choices on the wrong spots.
  if (notation && !analysis.notationBoard) return null;
  const seen = new Set();
  const positions = [];
  for (const { frame, logical, ...position } of analysis.positions) {
    const frameIndex = notation ? logical : frame;
    if (!Number.isInteger(frameIndex) || seen.has(frameIndex)) continue;
    seen.add(frameIndex);
    positions.push({ frameIndex, ...(notation ? translateIds(position, analysis.notationBoard) : position) });
  }
  if (!positions.length) return null;
  return { model: analysis.model ?? null, perspective: analysis.perspective, positions };
}
