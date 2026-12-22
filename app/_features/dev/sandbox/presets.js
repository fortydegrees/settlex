import { buildableEdges, buildableNodes, TileTypes } from "@settlehex/game-core";
import { createCatanGame } from "../../../../lib/game-runtime/Game";
import { placeRoad, placeSettlement, playDevCardStart, updateValids } from "../../../../lib/game-runtime/Moves";

const SANDBOX_COLORS = ["sky", "rose", "amber", "lime"];
const SANDBOX_EMOJIS = ["😀", "😎", "🤖", "🦊"];

const cloneValue = (value) => JSON.parse(JSON.stringify(value));

const createDeterministicRandom = () => ({
  Number: () => 0.5,
  Shuffle: (items) => [...items]
});

const createPlayerIds = (numPlayers) =>
  Array.from({ length: numPlayers }, (_, index) => String(index));

const createPlacementContext = (numPlayers) => {
  const playerIds = createPlayerIds(numPlayers);

  return {
    numPlayers,
    phase: "placement",
    currentPlayer: playerIds[0],
    playOrder: playerIds,
    playOrderPos: 0,
    activePlayers: { [playerIds[0]]: "settlement" }
  };
};

const setNormalTurnState = (
  G,
  {
    playerId = "0",
    turnPhase = "preRoll",
    hasRolled = turnPhase !== "preRoll",
    lastRollTotal = hasRolled ? 8 : null,
    pendingDiscards = [],
    robberReturnToStage = null
  } = {}
) => {
  G.core.phase = "normal";
  G.core.turn.currentPlayerId = String(playerId);
  G.core.turn.phase = turnPhase;
  G.core.turn.hasRolled = hasRolled;
  G.core.turn.lastRollTotal = lastRollTotal;
  G.core.turn.pendingDiscards = [...pendingDiscards];
  G.robberReturnToStage = robberReturnToStage;
  G.valids = { nodes: [], edges: [], tiles: [] };
};

const createPlacementGame = (numPlayers) => {
  const game = createCatanGame({ includeEffects: false });
  const ctx = createPlacementContext(numPlayers);
  const G = game.setup({ ctx, random: createDeterministicRandom() }, {});

  updateValids({ G, ctx, playerID: ctx.currentPlayer }, "settlement");

  return { G, ctx };
};

const createPlacementMoveContext = (G, ctx, playerID) => ({
  G,
  ctx,
  playerID,
  effects: {},
  log: { setMetadata() {} },
  events: {
    setStage(stage) {
      ctx.activePlayers = { [playerID]: stage };
    },
    endTurn() {},
    endStage() {}
  }
});

const simulatePlacementSettlement = (G, ctx, playerID, preferredNodes = []) => {
  ctx.currentPlayer = playerID;
  G.core.turn.currentPlayerId = playerID;
  ctx.activePlayers = { [playerID]: "settlement" };

  updateValids({ G, ctx, playerID }, "settlement");
  const nodeId = preferredNodes.find((id) => G.valids.nodes.includes(id)) ?? G.valids.nodes[0];
  const moveContext = createPlacementMoveContext(G, ctx, playerID);
  placeSettlement.move(moveContext, nodeId);
};

const simulatePlacementTurn = (G, ctx, playerID, preferredNodes) => {
  simulatePlacementSettlement(G, ctx, playerID, preferredNodes);
  const moveContext = createPlacementMoveContext(G, ctx, playerID);
  const edgeId = G.valids.edges[0];
  placeRoad.move(moveContext, edgeId);
};

const createStartedGame = (numPlayers, openingPortResources = []) => {
  const { G, ctx } = createPlacementGame(numPlayers);

  G.placementOrder.forEach((playerID, index) => {
    const resource = openingPortResources[index];
    const port = resource && G.tiles.find(
      ({ type, tile }) => type === TileTypes.PORT && tile.resource === resource
    );
    simulatePlacementTurn(G, ctx, String(playerID), Object.values(port?.tile.nodes ?? {}));
  });

  setNormalTurnState(G, { playerId: "0", turnPhase: "preRoll", hasRolled: false });

  return G;
};

const addResources = (G, playerID, resources) => {
  G.core.playerStateById[String(playerID)].resources = [...resources];
};

const addDevCards = (G, playerID, devCards) => {
  const playerState = G.core.playerStateById[String(playerID)];
  playerState.devCards = [...devCards];
  playerState.devCardsBoughtThisTurn = [];
  playerState.devCardsPlayedThisTurn = 0;
};

const createGeneralScenario = () => {
  const G = createStartedGame(4);
  setNormalTurnState(G, { playerId: "0", turnPhase: "postRoll" });
  addResources(G, "0", [
    "Wood",
    "Brick",
    "Sheep",
    "Wheat",
    "Ore",
    "Ore",
    "Ore",
    "Wheat"
  ]);
  addDevCards(G, "0", ["knight"]);
  return G;
};

const createProductionEightScenario = () => {
  const { G } = createPlacementGame(2);
  setNormalTurnState(G);
  const [paying, blocked] = G.tiles.filter(({ tile }) => tile.number === 8);
  const payingNode = Object.values(paying.tile.nodes)[0];
  const blockedNode = Object.values(blocked.tile.nodes)[0];
  G.core.buildingsByNodeId = {
    [payingNode]: { type: "city", ownerId: "0" },
    [blockedNode]: { type: "settlement", ownerId: "1" }
  };
  G.core.playerStateById["0"].citiesRemaining--;
  G.core.playerStateById["1"].settlementsRemaining--;
  G.core.robberTileId = blocked.tile.id;
  G.core.ruleset.diceMode = "random";
  return G;
};

const createPostRollScenario = () => {
  const G = createStartedGame(4);
  setNormalTurnState(G, { playerId: "0", turnPhase: "postRoll" });
  addResources(G, "0", [
    "Wood",
    "Brick",
    "Sheep",
    "Wheat",
    "Ore",
    "Ore",
    "Ore",
    "Wheat"
  ]);
  return G;
};

const createPaidBuildScenario = () => {
  const G = createStartedGame(2);
  setNormalTurnState(G, { turnPhase: "postRoll" });
  // Extend a starting road to a vacant settlement site. Each purchase can
  // then be exercised without rolling or changing the other presets.
  const { core, coreTopology } = G;
  const normal = { initialPlacement: false };
  const edge = buildableEdges(core, coreTopology, "0", normal).find(id =>
    buildableNodes({ ...core, roadsByEdgeId: { ...core.roadsByEdgeId, [id]: "0" } }, coreTopology, "0", normal).length
  );
  if (edge != null) {
    core.roadsByEdgeId[edge] = "0";
    core.playerStateById["0"].roadsRemaining--;
  }
  addResources(G, "0", Object.values(core.ruleset.buildCosts).flatMap(cost =>
    Object.entries(cost).flatMap(([resource, count]) => Array(count).fill(resource))
  ));
  return G;
};

const createSettlementPlacementScenario = () => createPlacementGame(4).G;

const createRoadPlacementScenario = () => {
  const { G, ctx } = createPlacementGame(4);
  simulatePlacementSettlement(G, ctx, "0");
  G.core.phase = "placement";
  G.core.turn.currentPlayerId = "0";
  return G;
};

const createFinalRoadScenario = () => {
  const { G, ctx } = createPlacementGame(2);
  // Spread the four pairs across the board so the direction of the lift is visible.
  simulatePlacementTurn(G, ctx, "0", [41]);
  simulatePlacementTurn(G, ctx, "1", [23]);
  simulatePlacementTurn(G, ctx, "1", [15]);
  simulatePlacementSettlement(G, ctx, "0", [7]);
  return G;
};

const createRobberMoveScenario = (numPlayers = 4) => {
  const G = createStartedGame(numPlayers);
  // This preset exercises theft even though every fixture player starts at 2 VP.
  G.core.ruleset.friendlyRobber.enabled = false;
  setNormalTurnState(G, {
    playerId: "0",
    turnPhase: "robberMove",
    robberReturnToStage: "postRoll"
  });
  addResources(G, "1", ["Wood", "Sheep"]);
  if (numPlayers > 2) addResources(G, "2", ["Brick", "Wheat"]);
  return G;
};

const createDiscardScenario = () => {
  const G = createStartedGame(2);
  setNormalTurnState(G, {
    turnPhase: "robberDiscard",
    lastRollTotal: 7,
    pendingDiscards: ["0", "1"],
    robberReturnToStage: "postRoll"
  });
  G.diceRoll = [3, 4];
  addResources(G, "0", ["Wood", "Wood", "Wood", "Brick", "Sheep", "Sheep", "Wheat", "Wheat", "Ore", "Ore"]);
  addResources(G, "1", ["Wood", "Brick", "Brick", "Sheep", "Wheat", "Ore", "Ore", "Ore", "Wheat", "Sheep"]);
  return G;
};

const createTradeReadyScenario = (hand = ["Wood", "Wood", "Wood", "Wood", "Brick", "Brick"]) => {
  const G = createStartedGame(4);
  setNormalTurnState(G, { playerId: "0", turnPhase: "postRoll" });
  addResources(G, "0", hand);
  return G;
};

const createDevCardReadyScenario = (numPlayers = 4) => {
  const G = createStartedGame(numPlayers);
  setNormalTurnState(G, { playerId: "0", turnPhase: "postRoll" });
  addResources(G, "0", ["Sheep", "Wheat", "Ore", "Sheep", "Wheat", "Ore"]);
  addDevCards(G, "0", ["knight", "monopoly", "yearOfPlenty"]);
  return G;
};

const createDevCardPlayScenario = (numPlayers = 4) => {
  const G = createDevCardReadyScenario(numPlayers);
  addDevCards(G, "0", ["knight", "yearOfPlenty", "roadBuilding", "monopoly"]);
  // Allow a Knight steal at 2 VP. Monopoly has three contributors for
  // Wood, one for Brick and none for Ore.
  G.core.ruleset.friendlyRobber.enabled = false;
  addResources(G, "1", ["Wood", "Wood", "Sheep"]);
  if (numPlayers === 4) {
    addResources(G, "2", ["Wood", "Brick", "Wheat"]);
    addResources(G, "3", ["Wood", "Sheep"]);
  }
  return G;
};

const createDevCardChoiceScenario = (cardType) => {
  const G = createDevCardReadyScenario();
  const playerID = G.core.turn.currentPlayerId;
  const ctx = { currentPlayer: playerID, turn: 1, activePlayers: { [playerID]: "postRoll" } };
  playDevCardStart.move({ G, playerID, ctx }, cardType);
  return G;
};

const createGameOverScenario = () => {
  const G = createStartedGame(4);
  setNormalTurnState(G, { playerId: "0", turnPhase: "postRoll" });
  G.core.gameOver = { winnerId: "0", reason: "victoryPoints" };
  return G;
};

const PRESET_DEFINITIONS = [
  {
    id: "default",
    label: "General sandbox",
    numPlayers: 4,
    createScenarioState: createGeneralScenario
  },
  {
    id: "pre-roll",
    label: "Pre-roll · 1v1",
    numPlayers: 2,
    createScenarioState: () => createStartedGame(2)
  },
  {
    id: "port-ownership",
    label: "Player-coloured ports",
    numPlayers: 4,
    createScenarioState: () => createStartedGame(4, ["Brick", "Any", "Wood", "Wheat"])
  },
  {
    id: "port-claim",
    label: "Port claim animation",
    numPlayers: 2,
    colors: ["red", "sky"],
    createScenarioState: () => createPlacementGame(2).G
  },
  ...[
    ["production-eight", "Production 8 · after payout"],
    ["production-eight-current", "Production 8 · current timing"]
  ].map(([id, label]) => ({
    id, label, numPlayers: 2, fixedDice: [3, 5],
    createScenarioState: createProductionEightScenario
  })),
  {
    id: "post-roll",
    label: "Post-roll",
    numPlayers: 4,
    createScenarioState: createPostRollScenario
  },
  {
    id: "paid-builds",
    label: "Build and draw",
    numPlayers: 2,
    createScenarioState: createPaidBuildScenario
  },
  {
    id: "duel-cards",
    label: "1v1 · Play development cards",
    numPlayers: 2,
    createScenarioState: () => createDevCardPlayScenario(2)
  },
  {
    id: "duel-full-hand",
    label: "1v1 · Full hand",
    numPlayers: 2,
    createScenarioState: () => {
      const G = createPaidBuildScenario();
      addDevCards(G, "0", [
        "knight", "knight", "yearOfPlenty", "roadBuilding", "monopoly", "victoryPoint", "victoryPoint"
      ]);
      return G;
    }
  },
  {
    id: "duel-robber",
    label: "1v1 · Move the robber",
    numPlayers: 2,
    createScenarioState: () => createRobberMoveScenario(2)
  },
  {
    id: "settlement-placement",
    label: "Settlement placement",
    numPlayers: 4,
    createScenarioState: createSettlementPlacementScenario
  },
  {
    id: "road-placement",
    label: "Road placement",
    numPlayers: 4,
    createScenarioState: createRoadPlacementScenario
  },
  {
    id: "final-road",
    label: "Last road to first roll",
    numPlayers: 2,
    colors: ["sky", "rose"],
    createScenarioState: createFinalRoadScenario
  },
  {
    id: "discard",
    label: "Discard after a seven",
    numPlayers: 2,
    createScenarioState: createDiscardScenario
  },
  {
    id: "robber-move",
    label: "Robber move",
    numPlayers: 4,
    showTurnClock: true,
    createScenarioState: createRobberMoveScenario
  },
  {
    id: "trade-ready",
    label: "Trade ready",
    numPlayers: 4,
    showTurnClock: true,
    createScenarioState: createTradeReadyScenario
  },
  {
    id: "sparse-hand",
    label: "Sheep and Wheat",
    numPlayers: 4,
    createScenarioState: () => createTradeReadyScenario(["Wheat", "Sheep", "Sheep", "Sheep", "Sheep"])
  },
  {
    id: "dev-card-ready",
    label: "Dev-card ready",
    numPlayers: 4,
    createScenarioState: createDevCardReadyScenario
  },
  {
    id: "play-dev-cards",
    label: "Play development cards",
    numPlayers: 4,
    createScenarioState: createDevCardPlayScenario
  },
  {
    id: "monopoly",
    label: "Monopoly resource choice",
    numPlayers: 4,
    createScenarioState: () => createDevCardChoiceScenario("monopoly")
  },
  {
    id: "year-of-plenty",
    label: "Year of Plenty resource choice",
    numPlayers: 4,
    createScenarioState: () => createDevCardChoiceScenario("yearOfPlenty")
  },
  {
    id: "game-over",
    label: "Game over",
    numPlayers: 4,
    createScenarioState: createGameOverScenario
  }
];

export const SANDBOX_PRESETS = PRESET_DEFINITIONS.map((preset) => {
  const playerIds = createPlayerIds(preset.numPlayers);

  return {
    ...preset,
    playerIds,
    defaultViewerSeat: playerIds[0],
    devScenarioState: preset.createScenarioState()
  };
});

export function getSandboxPreset(id) {
  return (
    SANDBOX_PRESETS.find((preset) => preset.id === id) ?? SANDBOX_PRESETS[0]
  );
}

export function coerceViewerSeat(preset, viewerSeat) {
  const playerIds = preset?.playerIds ?? [];
  if (playerIds.includes(String(viewerSeat))) {
    return String(viewerSeat);
  }
  return playerIds[0] ?? "0";
}

export function buildSandboxMatchMetadata(preset) {
  return (preset?.playerIds ?? []).map((playerId, index) => ({
    id: playerId,
    name: (index === 0 && preset.firstSeatName) || `Visitor ${index + 1}`,
    data: {
      emoji: SANDBOX_EMOJIS[index % SANDBOX_EMOJIS.length],
      color: preset?.colors?.[index] ?? SANDBOX_COLORS[index % SANDBOX_COLORS.length]
    }
  }));
}

export function cloneSandboxPreset(id) {
  const preset = getSandboxPreset(id);
  return {
    ...preset,
    playerIds: [...preset.playerIds],
    devScenarioState: cloneValue(preset.devScenarioState)
  };
}
