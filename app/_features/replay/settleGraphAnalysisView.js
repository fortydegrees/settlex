// Turns the stored SettleGraph analysis (payload.analysis, one position per
// player decision) into what the replay shows at the current frame: the bot's
// read, its top choices in words, the marks it draws on the existing board and
// where the move actually played ranked. Pure: the replay panel and the board
// overlay both read the same view.

const NUMBERED_CHOICES = 3;
const MIN_HEAT = 0.01;

const DEV_CARD_NAMES = {
  knight: "Knight",
  roadBuilding: "Road Building",
  yearOfPlenty: "Year of Plenty",
  monopoly: "Monopoly",
  victoryPoint: "Victory Point",
};

const PIPS = { 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 8: 5, 9: 4, 10: 3, 11: 2, 12: 1 };

/** Positions keyed by the replay frame they belong to. */
export function indexSettleGraphAnalysis(analysis) {
  const byFrame = new Map();
  for (const position of analysis?.positions ?? []) {
    if (Number.isInteger(position?.frameIndex)) byFrame.set(position.frameIndex, position);
  }
  return byFrame;
}

const landTiles = (state) =>
  (state?.G?.tiles ?? []).filter((entry) => entry?.type === "Land" && entry.tile);

const tileText = (tile) =>
  tile?.number ? `${tile.number} ${tile.resource}` : tile?.resource ?? "a tile";

function spotText(state, nodeId) {
  const id = Number(nodeId);
  const tiles = landTiles(state)
    .map(({ tile }) => tile)
    .filter((tile) => Object.values(tile.nodes ?? {}).includes(id))
    .sort((a, b) => (PIPS[b.number] ?? 0) - (PIPS[a.number] ?? 0));
  const parts = tiles.filter((tile) => tile.number).map(tileText);
  const port = state?.G?.coreTopology?.portsByNodeId?.[String(id)];
  if (port) parts.push(port === "Any" ? "3:1 port" : `${port} port`);
  return parts.length ? parts.join(" · ") : "the desert";
}

function tileById(state, tileId) {
  return landTiles(state).find(({ tile }) => String(tile.id) === String(tileId))?.tile ?? null;
}

/** Board targets of a planned move list: nodes, edges ("a,b") and tiles. */
export function getPlanTargets(moves) {
  const targets = { nodes: [], edges: [], tiles: [] };
  for (const { move, args = [] } of moves ?? []) {
    if (move === "placeSettlement" || move === "placeCity") targets.nodes.push(Number(args[0]));
    if (move === "placeRoad" || move === "placeRoadFromDevCard") targets.edges.push(String(args[0]));
    if (move === "moveRobber") targets.tiles.push(Number(args[0]));
  }
  return targets;
}

const hasTargets = ({ nodes, edges, tiles }) => nodes.length + edges.length + tiles.length > 0;

/** A planned move list in words, for the top-choices list. */
export function describePlan(moves, state) {
  if (!Array.isArray(moves) || moves.length === 0) return "Discard";
  const [{ move, args = [] }] = moves;
  switch (move) {
    case "placeSettlement":
      return `Settlement on ${spotText(state, args[0])}`;
    case "placeCity":
      return `City on ${spotText(state, args[0])}`;
    case "placeRoad":
    case "placeRoadFromDevCard":
      return "Road";
    case "moveRobber":
      return `Robber to ${tileText(tileById(state, args[0]))}`;
    case "maritimeTrade": {
      const { give = [], receive = [] } = args[0] ?? {};
      return `Trade ${give.length} ${give[0] ?? ""} for ${receive.join(", ")}`.replace(/\s+/g, " ");
    }
    case "buyDevCard":
      return "Buy a development card";
    case "playDevCardStart":
      return `Play ${DEV_CARD_NAMES[args[0]] ?? "a development card"}`;
    case "rollDice":
      return "Roll the dice";
    case "endTurn":
      return "End the turn";
    case "discardResources":
      return "Discard";
    default:
      return move;
  }
}

// What changed on the board between a position and the next frame, for a
// played move the stored top choices do not include.
function boardChange(state, nextState) {
  const targets = { nodes: [], edges: [], tiles: [] };
  const before = state?.G?.core;
  const after = nextState?.G?.core;
  if (!before || !after) return targets;
  for (const [nodeId, building] of Object.entries(after.buildingsByNodeId ?? {})) {
    if (before.buildingsByNodeId?.[nodeId]?.type !== building?.type) targets.nodes.push(Number(nodeId));
  }
  for (const edgeId of Object.keys(after.roadsByEdgeId ?? {})) {
    if (!(edgeId in (before.roadsByEdgeId ?? {}))) targets.edges.push(edgeId);
  }
  if (after.robberTileId != null && after.robberTileId !== before.robberTileId) {
    targets.tiles.push(Number(after.robberTileId));
  }
  return targets;
}

/**
 * How the played move compares with the bot's top choice. SettleGraph's
 * numbers are move probabilities from its policy, not a measured loss, so the
 * words stay modest.
 *
 * @param {{ rank: number, p: number }} played
 * @param {{ p: number }} best the bot's top choice
 * @returns {{ kind: "best"|"close"|"considered"|"unlikely", label: string }}
 */
export function getPlayedVerdict(played, best) {
  if (played.rank === 1) return { kind: "best", label: "The bot's choice" };
  const ratio = best?.p > 0 ? played.p / best.p : 0;
  if (ratio >= 0.5) return { kind: "close", label: "Close to the bot's choice" };
  if (ratio >= 0.1) return { kind: "considered", label: "The bot considered it" };
  return { kind: "unlikely", label: "The bot would rarely play this" };
}

/** The read as two shares that sum to 1, plus a short phrase. */
export function describeRead({ seat, value }, players = []) {
  const ids = players.map((player) => String(player.id));
  const other = ids.find((id) => id !== String(seat)) ?? null;
  const share = Math.min(Math.max((1 + value) / 2, 0), 1);
  const shares = { [String(seat)]: share, ...(other == null ? {} : { [other]: 1 - share }) };
  const leaderId = value >= 0 ? String(seat) : other;
  const leader = players.find((player) => String(player.id) === leaderId)?.name ?? null;
  const strength = Math.abs(value);
  const text = strength < 0.15 || !leader ? "Even" : `${strength < 0.5 ? "Leans" : "Favours"} ${leader}`;
  return { shares, leaderId: strength < 0.15 ? null : leaderId, text };
}

const heat = (entries = {}) =>
  Object.entries(entries)
    .map(([id, p]) => ({ id: Number(id), p }))
    .filter(({ p }) => p >= MIN_HEAT)
    .sort((a, b) => b.p - a.p || a.id - b.id);

/**
 * @param {{ position: object|null, state: object, nextState?: object|null,
 *   players?: { id: string, name: string }[] }} options
 */
export function buildSettleGraphAnalysisView({ position, state, nextState = null, players = [] }) {
  if (!position) return null;
  const top = Array.isArray(position.top) ? position.top : [];
  // Discards are ranked a card at a time: no whole move to suggest.
  const rankedMoves = top.length > 0 && top[0].moves != null;
  const choices = rankedMoves
    ? top.map((choice, index) => ({
        rank: index + 1,
        p: choice.p,
        label: describePlan(choice.moves, state),
        targets: getPlanTargets(choice.moves),
      }))
    : [];
  let played = null;
  if (position.played) {
    const { rank, p } = position.played;
    const listed = choices[rank - 1];
    const targets = listed?.targets ?? boardChange(state, nextState);
    played = {
      rank,
      p,
      label: listed?.label ?? null,
      targets,
      verdict: getPlayedVerdict(position.played, top[0]),
    };
  }
  return {
    seat: String(position.seat),
    seatName: players.find((player) => String(player.id) === String(position.seat))?.name ?? null,
    read: describeRead(position, players),
    legal: position.legal ?? null,
    choices,
    played,
    board: {
      spots: heat(position.spots),
      tiles: heat(position.tiles),
      marks: choices.slice(0, NUMBERED_CHOICES).filter((choice) => hasTargets(choice.targets))
        .map(({ rank, targets }) => ({ rank, ...targets })),
      played: played && hasTargets(played.targets) ? played.targets : null,
    },
  };
}
