import {
  bestTradeRate,
  buildableEdges,
  buildableNodes,
  canAfford,
  canBuildCity,
  canBuildRoad,
  canBuildSettlement,
  canPlaceRobber,
  canPlayDevCard,
  getRobberVictims,
  ResourceType,
  STANDARD_RESOURCES,
  TileTypes
} from "@settlehex/game-core";
import { countResources } from "../../../lib/game-runtime/moves/resourceCounts.js";
import { buildLlmBoard, buildLlmPosition, DEV_CARD_TYPES } from "./decisionObservation.js";
import { isDiscardCountVector } from "./protocol.js";

const numericOrder = (a, b) => a - b;
const edgeOrder = (topology) => (a, b) => {
  const [startA, endA] = topology.edgeNodes[a];
  const [startB, endB] = topology.edgeNodes[b];
  return Math.min(startA, endA) - Math.min(startB, endB) ||
    Math.max(startA, endA) - Math.max(startB, endB);
};
const choice = (label, move, ...args) => ({ label, move, args });
const describeCards = (cards) => Object.entries(countResources(cards))
  .map(([resource, count]) => `${count} ${resource}`).join(" + ");

function roadChoices(core, topology, playerId, options, move = "placeRoad") {
  const action = move === "placeRoadFromDevCard" ? "Place free road" : "Build road";
  return buildableEdges(core, topology, playerId, options)
    .sort(edgeOrder(topology))
    .map((id) => choice(`${action} ${id}`, move, id));
}

function openingSettlementLabel(board, nodeId) {
  const adjacent = board.landTiles
    .filter(({ nodeIds }) => nodeIds.includes(nodeId))
    .slice(0, 3)
    .map(({ resource, roll }) => roll > 0 ? `${resource} ${roll}` : resource);
  const port = board.portsByNodeId[nodeId];
  const rates = board.rules.tradeRates;
  const portLabel = port === ResourceType.ANY
    ? `${rates.genericPort}:1 generic port`
    : `${rates.specificPort}:1 ${port} port`;
  return `Build settlement at node ${nodeId} beside ${adjacent.join(", ")}${port ? ` (${portLabel})` : ""}`;
}

function openingSettlementChoices(core, topology, playerId, board) {
  return buildableNodes(core, topology, playerId, { initialPlacement: true })
    .sort(numericOrder)
    .map((id) => choice(openingSettlementLabel(board, id), "placeSettlement", id));
}

function devCardStarts(G, playerId) {
  if (G.devCardPlay) return [];
  const { core, coreTopology } = G;
  return DEV_CARD_TYPES.filter((card) => {
    if (card === "victoryPoint" || !canPlayDevCard(core, playerId, card)) return false;
    return card !== "roadBuilding" || (
      core.playerStateById[playerId].roadsRemaining > 0 &&
      buildableEdges(core, coreTopology, playerId, { initialPlacement: false }).length > 0
    );
  }).map((card) => choice(`Play ${card}`, "playDevCardStart", card));
}

function maritimeChoices(core, resources, rates) {
  const hand = countResources(resources);
  const bank = countResources(core.bank.resources);
  return STANDARD_RESOURCES.flatMap((give) => {
    const rate = rates[give];
    const afterPayment = (hand[give] ?? 0) - rate;
    if (afterPayment < 0) return [];
    return STANDARD_RESOURCES
      .filter((receive) => !core.ruleset.bank.finite || bank[receive] > 0)
      .map((receive) => {
        const remaining = receive === give ? afterPayment + 1 : afterPayment;
        const label = `Trade ${rate} ${give} for 1 ${receive} (${remaining} ${give} left)`;
        return choice(label, "maritimeTrade", { give: Array(rate).fill(give), receive: [receive] });
      });
  });
}

function postRollOptions(G, playerId) {
  const { core, coreTopology } = G;
  const { ruleset } = core;
  const player = core.playerStateById[playerId];
  const choices = [];
  const targetsBeforePayment = {};
  const options = { initialPlacement: false };

  function addBuilds(type, payment, targets, toChoice) {
    if (!payment.ok && payment.error !== "insufficient-resources") return;
    const ids = targets();
    if (payment.ok) choices.push(...ids.map(toChoice));
    else if (ids.length > 0) targetsBeforePayment[type] = ids;
  }

  addBuilds("road", canBuildRoad(core, playerId),
    () => buildableEdges(core, coreTopology, playerId, options).sort(edgeOrder(coreTopology)),
    id => choice(`Build road ${id}`, "placeRoad", id));
  addBuilds("settlement", canBuildSettlement(core, playerId),
    () => buildableNodes(core, coreTopology, playerId, options).sort(numericOrder),
    id => choice(`Build settlement at node ${id}`, "placeSettlement", id));
  addBuilds("city", canBuildCity(core, playerId),
    () => Object.entries(core.buildingsByNodeId)
      .filter(([, building]) => building.ownerId === playerId && building.type === "settlement")
      .map(([id]) => Number(id)).sort(numericOrder),
    id => choice(`Upgrade node ${id} to a city`, "placeCity", id));

  if (ruleset.devCardsEnabled && core.devDeck.length > 0 &&
      canAfford(ruleset.buildCosts.devCard, player.resources)) {
    choices.push(choice("Buy a development card", "buyDevCard"));
  }
  choices.push(...devCardStarts(G, playerId));
  const maritimeRates = Object.fromEntries(STANDARD_RESOURCES.map(resource =>
    [resource, bestTradeRate(core, coreTopology, playerId, resource)]));
  choices.push(...maritimeChoices(core, player.resources, maritimeRates));
  if (canEndTurn(core)) choices.push(choice("End turn", "endTurn"));
  return { choices, planning: { targetsBeforePayment, maritimeRates } };
}

function canEndTurn(core) {
  const { turn } = core;
  return turn.hasRolled && turn.phase === "postRoll" && turn.pendingDiscards.length === 0;
}

function robberChoices(core, topology, playerId) {
  return topology.tiles
    .filter(({ type, tile }) => type === TileTypes.LAND && canPlaceRobber(core, topology, tile.id))
    .map(({ tile }) => tile.id)
    .sort(numericOrder)
    .flatMap((id) => {
      const victims = getRobberVictims(core, topology, id, playerId)
        .filter((victim) => core.playerStateById[victim]?.resources.length > 0);
      // This website move automatically targets the sole eligible opponent in a duel.
      if (victims.length > 1) return [];
      const target = victims.length ? ` and steal from seat ${victims[0]}` : "";
      return [choice(`Move robber to tile ${id}${target}`, "moveRobber", id)];
    });
}

function devCardChoices(G, playerId) {
  const { core, devCardPlay } = G;
  if (devCardPlay?.playerId !== playerId ||
      !canPlayDevCard(core, playerId, devCardPlay.type)) return [];
  if (devCardPlay.type === "monopoly") {
    return STANDARD_RESOURCES.map((resource) =>
      choice(`Take opponents' ${resource}`, "confirmDevCardPlay", resource)
    );
  }
  if (devCardPlay.type !== "yearOfPlenty") return [];

  const bank = countResources(core.bank.resources);
  const available = core.ruleset.bank.finite
    ? STANDARD_RESOURCES.filter((resource) => bank[resource] > 0)
    : STANDARD_RESOURCES;
  const count = core.ruleset.bank.finite ? Math.min(2, core.bank.resources.length) : 2;
  if (count === 0) return [choice("Resolve Year of Plenty with an empty bank", "confirmDevCardPlay", [])];
  if (count === 1) {
    return available.map((resource) => choice(`Take 1 ${resource}`, "confirmDevCardPlay", [resource]));
  }
  return available.flatMap((first, index) => available.slice(index)
    .filter((second) => first !== second || !core.ruleset.bank.finite || bank[first] >= 2)
    .map((second) => {
      const cards = [first, second];
      return choice(`Take ${describeCards(cards)}`, "confirmDevCardPlay", cards);
    })
  );
}

function discardDecision(resources) {
  const counts = countResources(resources);
  const requiredCount = Math.floor(resources.length / 2);
  const availableCounts = STANDARD_RESOURCES.map((resource) => counts[resource] ?? 0);
  const presentResources = STANDARD_RESOURCES.filter((resource) => counts[resource] > 0);
  if (requiredCount === 0 || (presentResources.length === 1 && counts[presentResources[0]] >= requiredCount)) {
    const cards = Array(requiredCount).fill(presentResources[0]);
    return { choices: [choice(`Discard ${describeCards(cards)}`, "discardResources", cards)] };
  }
  return { choices: [], discard: { requiredCount, availableCounts } };
}

export function resolveLlmDiscard({ requiredCount, availableCounts }, discardCounts) {
  if (!isDiscardCountVector(discardCounts) ||
      discardCounts.some((count, index) => count > availableCounts[index]) ||
      discardCounts.reduce((sum, count) => sum + count, 0) !== requiredCount) return null;
  const cards = STANDARD_RESOURCES.flatMap((resource, index) => Array(discardCounts[index]).fill(resource));
  return { move: "discardResources", args: [cards] };
}

function getChoices(state, playerId, board, position) {
  const { G, ctx } = state;
  const { core, coreTopology } = G;
  const player = core.playerStateById[playerId];
  const stage = position.stage;
  if (ctx.gameover || core.gameOver || !stage) return [];

  if (ctx.phase === "preGame" && stage === "waiting") {
    return G.preGame?.readyByPlayerId?.[playerId] ? [] : [choice("Ready up", "readyUp")];
  }
  if (ctx.currentPlayer !== playerId) return [];

  if (ctx.phase === "placement") {
    if (stage === "settlement" && player.settlementsRemaining > 0) {
      return openingSettlementChoices(core, coreTopology, playerId, board);
    }
    if (stage === "road" && player.roadsRemaining > 0) {
      const fromNodeId = core.pendingRoadFromNodeIdByPlayer[playerId];
      if (fromNodeId != null) {
        return roadChoices(core, coreTopology, playerId, { initialPlacement: true, fromNodeId });
      }
    }
    return [];
  }
  if (ctx.phase !== "main") return [];

  switch (stage) {
    case "preRoll":
      return [choice("Roll dice", "rollDice"), ...devCardStarts(G, playerId)];
    case "moveRobber":
      return robberChoices(core, coreTopology, playerId);
    case "devCardChoice":
      return devCardChoices(G, playerId);
    case "roadBuilding": {
      if (G.devCardPlay?.type !== "roadBuilding" || G.devCardPlay.playerId !== playerId) return [];
      const choices = player.roadsRemaining > 0 && G.devCardPlay.pendingRoads > 0
        ? roadChoices(core, coreTopology, playerId, { initialPlacement: false }, "placeRoadFromDevCard")
        : [];
      choices.push(choice("Decline remaining free roads", "cancelDevCardPlay"));
      if (canEndTurn(core)) choices.push(choice("Decline remaining free roads and end turn", "endTurn"));
      return choices;
    }
    default:
      return [];
  }
}

function openingOptions({ G, ctx }, playerId, settlementChoices) {
  const { core, coreTopology } = G;
  const { playOrder, playOrderPos } = ctx;
  const { pieceLimits } = core.ruleset;
  const player = core.playerStateById[playerId];
  const consecutiveTurns = playOrder[playOrderPos] === playerId &&
    playOrder[playOrderPos + 1] === playerId ? 2 : 1;
  const maxPairs = Math.min(
    consecutiveTurns,
    2 - (pieceLimits.settlements - player.settlementsRemaining),
    2 - (pieceLimits.roads - player.roadsRemaining)
  );
  if (maxPairs < 1) return null;

  const sites = settlementChoices.flatMap(({ args: [nodeId] }) => {
    const roadTo = buildableEdges(core, coreTopology, playerId, {
      initialPlacement: true,
      fromNodeId: nodeId
    }).map((edge) => {
      const [a, b] = coreTopology.edgeNodes[edge];
      return a === nodeId ? b : a;
    }).sort(numericOrder);
    return roadTo.length > 0 ? [[nodeId, roadTo]] : [];
  });
  return sites.length > 0 ? { maxPairs, sites } : null;
}

export function buildLlmDecision(state, playerId) {
  const id = String(playerId);
  if (!state?.ctx || !state.G?.core?.players.includes(id) || !state.G?.coreTopology) {
    return { board: null, position: null, choices: [] };
  }
  const { core } = state.G;
  const board = buildLlmBoard(state.G.coreTopology, core.ruleset);
  const position = buildLlmPosition(state, id);
  if (position.phase === "main" && position.stage === "robberDiscard" &&
      !state.ctx.gameover && !core.gameOver && core.turn.pendingDiscards.includes(id)) {
    return { board, position, ...discardDecision(core.playerStateById[id].resources) };
  }
  if (position.phase === "main" && position.stage === "postRoll" &&
      !state.ctx.gameover && !core.gameOver && state.ctx.currentPlayer === id) {
    return { board, position, ...postRollOptions(state.G, id) };
  }
  const choices = getChoices(state, id, board, position);
  const decision = { board, position, choices };
  if (choices.length > 0 && position.phase === "placement" && position.stage === "settlement") {
    const opening = openingOptions(state, id, choices);
    if (opening) return { ...decision, opening };
  }
  return decision;
}
