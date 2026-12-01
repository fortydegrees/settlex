import {
  getLongestRoadLength,
  getPublicVictoryPoints,
  getVictoryPoints,
  STANDARD_RESOURCES,
  TileTypes
} from "@settlehex/game-core";
import { countResources } from "../../../lib/game-runtime/moves/resourceCounts.js";
import { normalizeTableTalk } from "../../../lib/shared/tableTalk.js";

export const DEV_CARD_TYPES = ["knight", "roadBuilding", "yearOfPlenty", "monopoly", "victoryPoint"];
const STAGES = new Set([
  "waiting", "settlement", "road", "preRoll", "postRoll",
  "robberDiscard", "moveRobber", "devCardChoice", "roadBuilding"
]);
const MAX_EVENTS = 24;
const MAX_RECENT_ROLLS = 24;
const SYSTEM_PHASE_EVENTS = new Set(["phase:placement", "phase:main"]);
const integerOrNull = (value) => Number.isInteger(value) ? value : null;

function allowCounts(values, types = STANDARD_RESOURCES) {
  return Object.fromEntries(types
    .filter((type) => Number.isInteger(values?.[type]) && values[type] > 0)
    .map((type) => [type, values[type]]));
}

export function buildLlmBoard(topology, rules) {
  const { friendlyRobber, tradeRates, buildCosts } = rules;
  return {
    landTiles: topology.tiles
      .filter(({ type }) => type === TileTypes.LAND)
      .map(({ coordinate, tile }) => ({
        tileId: tile.id,
        resource: tile.resource,
        roll: tile.number ?? null,
        coordinate: [...coordinate],
        nodeIds: Object.values(tile.nodes)
      }))
      .sort((a, b) => a.tileId - b.tileId),
    edgeIds: [...topology.edgeIds].sort(),
    portsByNodeId: Object.fromEntries(Object.entries(topology.portsByNodeId)),
    rules: {
      victoryPointsToWin: rules.victoryPointsToWin,
      points: { settlement: 1, city: 2, victoryPointCard: 1, longestRoad: 2, largestArmy: 2 },
      victory: "Reach the target on your own turn. Hidden victory-point cards count immediately.",
      initialDevCardCounts: rules.devCardsEnabled ? allowCounts(rules.devCardCounts, DEV_CARD_TYPES) : {},
      discardLimit: rules.discardLimit,
      diceMode: rules.diceMode,
      diceMechanics: rules.diceMode === "balanced"
        ? "Draw from 36 dice pairs without replacement. Refill before a roll with fewer than 13 remaining. Weights account for the last five totals and balance sevens between seats."
        : "Roll two independent six-sided dice.",
      production: {
        settlement: 1,
        city: 2,
        robberBlocks: true,
        ...(rules.bank.finite ? {
          shortage: "A sole claimant gets the remaining cards. Multiple claimants get none of that resource."
        } : {})
      },
      friendlyRobber: { enabled: friendlyRobber.enabled, vpThreshold: friendlyRobber.vpThreshold },
      finiteBank: rules.bank.finite,
      tradeRates: {
        bank: tradeRates.bank,
        genericPort: tradeRates.genericPort,
        specificPort: tradeRates.specificPort
      },
      buildCosts: {
        road: allowCounts(buildCosts.road),
        settlement: allowCounts(buildCosts.settlement),
        city: allowCounts(buildCosts.city),
        devCard: allowCounts(buildCosts.devCard)
      },
      longestRoadMinLength: rules.longestRoadMinLength,
      largestArmyMinKnights: rules.largestArmyMinKnights
    }
  };
}

function eventData(type, actorId, data, playerId, seats) {
  switch (type) {
    case "roll":
      return { total: integerOrNull(data.total) };
    case "build:settlement":
    case "build:city":
      return { nodeId: integerOrNull(data.nodeId), initialPlacement: data.initialPlacement === true };
    case "build:road":
      return {
        edgeId: typeof data.edgeId === "string" && /^\d+,\d+$/.test(data.edgeId) ? data.edgeId : null,
        initialPlacement: data.initialPlacement === true,
        free: data.free === true
      };
    case "resource:gain":
    case "discard":
      return { resources: allowCounts(data.resources) };
    case "resource:shortage": {
      const { resource, required, available } = data;
      if (!STANDARD_RESOURCES.includes(resource) || !Number.isInteger(required) ||
          !Number.isInteger(available) || available < 0 || required <= available) return null;
      return {
        resource, required, available,
        allocatedByPlayerId: allowCounts(data.allocatedByPlayerId, seats)
      };
    }
    case "trade:maritime":
      return { give: allowCounts(data.give), receive: allowCounts(data.receive) };
    case "table:talk": {
      const text = normalizeTableTalk(data.text);
      return text ? { text } : null;
    }
    case "dev:buy":
      return actorId === playerId && DEV_CARD_TYPES.includes(data.cardType)
        ? { cardType: data.cardType }
        : {};
    case "dev:play":
      return DEV_CARD_TYPES.includes(data.cardType) ? { cardType: data.cardType } : {};
    case "dev:monopolyResult":
      return {
        resource: STANDARD_RESOURCES.includes(data.resource) ? data.resource : null,
        amountStolen: integerOrNull(data.amountStolen)
      };
    case "robber:move":
      return { tileId: integerOrNull(data.tileId) };
    case "robber:steal": {
      const victimId = seats.includes(data.victimId) ? data.victimId : null;
      return (actorId === playerId || victimId === playerId) && STANDARD_RESOURCES.includes(data.resource)
        ? { victimId, resource: data.resource }
        : { victimId };
    }
    case "award:longestRoad":
    case "award:largestArmy":
      return { previousOwnerId: seats.includes(data.previousOwnerId) ? data.previousOwnerId : null };
    case "turn:end":
    case "robber:skip":
    case "phase:placement":
    case "phase:main":
      return {};
    default:
      return null;
  }
}

function eventWindow(log, playerId, seats, seenLogLength = null) {
  const events = [];
  const enriched = seenLogLength !== null;
  let unreadCount = 0;
  for (let i = log.length - 1; i >= 0; i--) {
    const unread = enriched && i >= seenLogLength;
    if (!unread && events.length >= MAX_EVENTS) break;
    const { type, actorId, turn, data, forced } = log[i] ?? {};
    if (type === "table:talk" && !enriched) continue;
    const isShortage = type === "resource:shortage" && actorId == null;
    const isSystemPhase = actorId === "system" && SYSTEM_PHASE_EVENTS.has(type);
    if (!isShortage && !isSystemPhase && !seats.includes(actorId)) continue;
    const visibleData = eventData(type, actorId, data ?? {}, playerId, seats);
    if (visibleData === null) continue;
    events.push({
      type, actorId: isShortage ? "system" : actorId, turn: integerOrNull(turn), data: visibleData,
      ...(forced === true ? { forced: true } : {})
    });
    if (unread) unreadCount++;
  }
  return { events: events.reverse(), newEventsStart: events.length - unreadCount };
}

export function buildLlmEventWindow({ G }, playerId, seenLogLength) {
  // The authoritative gameLog is append-only. Counting raw rows keeps the
  // cursor stable even when some entries are hidden from this seat.
  return eventWindow(G?.gameLog ?? [], playerId, G?.core?.players ?? [], seenLogLength);
}

function recentRolls(log, seats) {
  const rolls = [];
  for (let i = log.length - 1; i >= 0 && rolls.length < MAX_RECENT_ROLLS; i--) {
    const { type, actorId, data } = log[i] ?? {};
    if (type === "roll" && seats.includes(actorId) &&
        Number.isInteger(data?.total) && data.total >= 2 && data.total <= 12) {
      rolls.push([actorId, data.total]);
    }
  }
  return rolls.reverse();
}

function publicBankCounts(resources) {
  const counts = countResources(resources);
  return Object.fromEntries(STANDARD_RESOURCES.map((resource) => [resource, counts[resource] ?? 0]));
}

function publicSeat(core, topology, id) {
  const player = core.playerStateById[id];
  return {
    id,
    victoryPoints: getPublicVictoryPoints(core, id),
    resourceCount: player.resources.length,
    devCardCount: player.devCards.length,
    piecesRemaining: {
      roads: player.roadsRemaining,
      settlements: player.settlementsRemaining,
      cities: player.citiesRemaining
    },
    knightsPlayed: player.knightsPlayed,
    longestRoadLength: getLongestRoadLength(core, topology, id)
  };
}

export function buildLlmPosition({ G, ctx }, playerId) {
  const { core, coreTopology, devCardPlay } = G;
  const gameLog = G.gameLog ?? [];
  const self = core.playerStateById[playerId];
  const stage = ctx.activePlayers?.[playerId];
  return {
    phase: ctx.phase,
    stage: STAGES.has(stage) ? stage : null,
    turn: ctx.turn,
    currentPlayer: ctx.currentPlayer,
    ...(core.players.length > 2 ? {
      modeId: G.modeId, rulesetId: G.rulesetId,
      turnOrder: [...(ctx.playOrder ?? core.players)], turnOrderIndex: ctx.playOrderPos
    } : {}),
    lastRoll: core.turn.lastRollTotal,
    recentRolls: recentRolls(gameLog, core.players),
    ...(core.ruleset.bank.finite ? { bankResourceCounts: publicBankCounts(core.bank.resources) } : {}),
    pendingDiscards: [...core.turn.pendingDiscards],
    robberTileId: core.robberTileId,
    devCardsRemaining: core.devDeck.length,
    self: {
      ...publicSeat(core, coreTopology, playerId),
      victoryPoints: getVictoryPoints(core, playerId),
      resources: allowCounts(countResources(self.resources)),
      devCards: allowCounts(countResources(self.devCards), DEV_CARD_TYPES),
      devCardsBoughtThisTurn: allowCounts(countResources(self.devCardsBoughtThisTurn), DEV_CARD_TYPES),
      devCardsPlayedThisTurn: self.devCardsPlayedThisTurn
    },
    opponents: core.players
      .filter((id) => id !== playerId)
      .map((id) => publicSeat(core, coreTopology, id)),
    awards: {
      longestRoadOwnerId: core.awards.longestRoadOwnerId,
      largestArmyOwnerId: core.awards.largestArmyOwnerId
    },
    buildings: Object.entries(core.buildingsByNodeId).map(([id, { ownerId, type }]) => ({
      nodeId: Number(id), ownerId, type
    })),
    roads: Object.entries(core.roadsByEdgeId)
      .map(([edgeId, ownerId]) => ({ edgeId, ownerId })),
    ...(devCardPlay?.playerId === playerId ? {
      developmentInPlay: {
        cardType: devCardPlay.type,
        returnStage: devCardPlay.startedFromStage,
        roadsRemaining: devCardPlay.pendingRoads
      }
    } : {}),
    events: eventWindow(gameLog, playerId, core.players).events
  };
}
