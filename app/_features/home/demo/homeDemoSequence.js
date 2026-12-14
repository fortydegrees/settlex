const BLUE = "home-blue";
const RED = "home-red";

export const HOME_DEMO_PLAYER_COLORS = Object.freeze({
  [BLUE]: "royal",
  [RED]: "red",
});

export const HOME_DEMO_CONFIG = Object.freeze({
  commitLeadMs: 90,
  fadeMs: 320,
  resetHoldMs: 4200,
});

const road = (atMs, playerId, a, b) => ({
  atMs, playerId, type: "place-road", target: { edgeId: [a, b].sort((x, y) => x - y).join(",") },
});
const settlement = (atMs, playerId, nodeId) => ({
  atMs, playerId, type: "place-settlement", target: { nodeId },
});
const city = (atMs, playerId, nodeId) => ({
  atMs, playerId, type: "place-city", target: { nodeId },
});

export function createHomeDemoPieceState(initialPieces) {
  return {
    roadsByEdgeId: { ...initialPieces?.roadsByEdgeId },
    buildingsByNodeId: { ...initialPieces?.buildingsByNodeId },
  };
}

// A pair is [settlement, road endpoint]. Join the duel halfway through
// setup, then show the return picks in reverse order. Only visible builds
// are replayed. The time between them is editorial, not simulated turns.
function duel(id, { red, blue }, moves) {
  const startingMoves = [
    settlement(0, RED, red[0][0]), road(0, RED, ...red[0]),
    settlement(0, BLUE, blue[0][0]), road(0, BLUE, ...blue[0]),
  ];
  const setup = [
    settlement(140, BLUE, blue[1][0]), road(400, BLUE, ...blue[1]),
    settlement(740, RED, red[1][0]), road(1000, RED, ...red[1]),
  ];
  const events = [...setup.map(event => ({ ...event, setupPhase: true })), ...moves]
    .map(event => ({ ...event, id: `${id}-${event.atMs}` }));
  return {
    id,
    initialPieces: startingMoves.reduce(applyHomeDemoEvent, createHomeDemoPieceState()),
    events,
    durationMs: events.at(-1).atMs + HOME_DEMO_CONFIG.resetHoldMs,
  };
}

export const HOME_DEMO_SCENES = [
  // Both roads reach 32. Blue takes it, so Red upgrades and takes the
  // wood port on the opposite coast before Blue can get there.
  duel("race-to-the-junction", { red: [[6, 7], [34, 31]], blue: [[23, 20], [30, 29]] }, [
    road(2120, BLUE, 29, 32),
    road(3600, RED, 31, 32),
    settlement(5100, BLUE, 32),
    city(8050, RED, 34),
    road(10700, BLUE, 23, 22),
    road(12900, RED, 6, 11),
    road(14900, RED, 11, 10),
    settlement(16400, RED, 10),
    road(19600, BLUE, 22, 37),
    settlement(21500, BLUE, 37),
    road(25100, RED, 34, 43),
    road(27600, RED, 43, 44),
    settlement(29600, RED, 44),
    city(33700, BLUE, 23),
  ]),
  // A general port for Blue, a wheat port for Red. Each then doubles
  // production at the settlement supplying their port.
  duel("trading-coasts", { red: [[34, 43], [42, 47]], blue: [[11, 20], [30, 25]] }, [
    road(2000, BLUE, 25, 26),
    settlement(3680, BLUE, 26),
    road(5750, RED, 47, 48),
    settlement(7400, RED, 48),
    city(10300, RED, 42),
    city(13300, BLUE, 30),
    road(16700, BLUE, 20, 23),
    settlement(18500, BLUE, 23),
    road(21700, RED, 43, 46),
    settlement(23400, RED, 46),
    road(26500, BLUE, 11, 6),
    road(28200, BLUE, 6, 9),
    settlement(30400, BLUE, 9),
    city(34000, RED, 34),
  ]),
  // Blue joins two roads across the centre. Red cuts that five-road
  // chain at 21, forcing Blue to turn north.
  duel("cut-the-road", { red: [[6, 7], [25, 30]], blue: [[10, 11], [32, 31]] }, [
    road(2100, BLUE, 11, 20),
    road(3460, BLUE, 20, 21),
    road(5200, BLUE, 31, 21),
    road(7380, RED, 7, 18),
    road(8930, RED, 18, 21),
    settlement(11100, RED, 21),
    road(14400, BLUE, 31, 34),
    settlement(16100, BLUE, 34),
    city(19200, RED, 25),
    road(22700, BLUE, 34, 43),
    road(24900, BLUE, 43, 44),
    settlement(26900, BLUE, 44),
    road(29800, RED, 30, 38),
    settlement(31900, RED, 38),
    city(35100, BLUE, 10),
  ]),
];

export function prepareHomeDemoEventState(state, event) {
  if (event?.type !== "place-city") return state;

  const nodeId = event.target?.nodeId;
  const currentBuilding = state?.buildingsByNodeId?.[nodeId];
  if (
    nodeId == null ||
    currentBuilding?.type !== "settlement" ||
    currentBuilding.playerId !== event.playerId
  ) {
    return state;
  }

  const buildingsByNodeId = { ...state.buildingsByNodeId };
  delete buildingsByNodeId[nodeId];
  return {
    ...state,
    buildingsByNodeId
  };
}

export function applyHomeDemoEvent(state, event) {
  if (!event) return state;

  if (event.type === "place-road") {
    const edgeId = event.target?.edgeId;
    if (!edgeId) return state;
    return {
      ...state,
      roadsByEdgeId: {
        ...state.roadsByEdgeId,
        [edgeId]: { edgeId, playerId: event.playerId }
      }
    };
  }

  const nodeId = event.target?.nodeId;
  if (nodeId == null) return state;

  const type = event.type === "place-city" ? "city" : "settlement";
  return {
    ...state,
    buildingsByNodeId: {
      ...state.buildingsByNodeId,
      [nodeId]: { nodeId, playerId: event.playerId, type }
    }
  };
}

export function getHomeDemoReducedMotionPieceState() {
  const opening = HOME_DEMO_SCENES[0];
  // Hold on the won junction and Red’s answering city.
  const reply = opening.events.findIndex(event => event.type === "place-city");
  return opening.events.slice(0, reply + 1).reduce(applyHomeDemoEvent, opening.initialPieces);
}
