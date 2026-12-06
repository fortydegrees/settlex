import { STANDARD_RESOURCES } from "../types";
import type { DevCardType, Resource } from "../types";

const CARD_RESOURCES: readonly Resource[] = STANDARD_RESOURCES;
import type { GameState } from "../core/state";
import type { BoardTopology } from "../core/topology";
import { buildableEdges } from "./buildability";
import { canAfford, spendResources } from "./buildActions";
import { recomputeCaches } from "./apply";
import { checkAndApplyWin, recomputeLargestArmy, recomputeLongestRoad } from "./victory";

function isSpendError(
  result: { ok: true } | { ok: false; error: string }
): result is { ok: false; error: string } {
  return result.ok === false;
}

export function createStandardDevDeck(): DevCardType[] {
  return [
    ...Array(14).fill("knight"),
    ...Array(5).fill("victoryPoint"),
    ...Array(2).fill("roadBuilding"),
    ...Array(2).fill("yearOfPlenty"),
    ...Array(2).fill("monopoly")
  ];
}

export function buyDevCard(
  state: GameState,
  playerId: string
): { ok: true; cardType: DevCardType } | { ok: false; error: string } {
  if (!state.ruleset.devCardsEnabled) {
    return { ok: false, error: "dev-cards-disabled" };
  }
  const player = state.playerStateById[playerId];
  if (!player) {
    return { ok: false, error: "unknown-player" };
  }
  if (state.devDeck.length === 0) {
    return { ok: false, error: "deck-empty" };
  }
  if (!canAfford(state.ruleset.buildCosts.devCard, player.resources)) {
    return { ok: false, error: "insufficient-resources" };
  }

  const spent = spendResources(
    state.ruleset.buildCosts.devCard,
    player.resources,
    state.bank.resources,
    state.ruleset.bank.finite
  );
  if (isSpendError(spent)) {
    return { ok: false, error: spent.error };
  }

  const card = state.devDeck.shift() as DevCardType;
  player.devCards.push(card);
  player.devCardsBoughtThisTurn.push(card);
  checkAndApplyWin(state, playerId);
  return { ok: true, cardType: card };
}

export function canPlayDevCard(
  state: GameState,
  playerId: string,
  card: DevCardType
): boolean {
  const player = state.playerStateById[playerId];
  if (!player) {
    return false;
  }
  if (!player.devCards.includes(card)) {
    return false;
  }
  if (card !== "victoryPoint" && player.devCardsPlayedThisTurn >= 1) {
    return false;
  }
  if (player.devCardsBoughtThisTurn.includes(card)) {
    const totalOfType = player.devCards.filter((c) => c === card).length;
    const boughtThisTurn = player.devCardsBoughtThisTurn.filter(
      (c) => c === card
    ).length;
    if (boughtThisTurn >= totalOfType) {
      return false;
    }
  }
  return true;
}

export function getPlayableDevCardCounts(
  state: GameState,
  playerId: string,
  board?: BoardTopology
): Record<DevCardType, number> {
  const emptyCounts: Record<DevCardType, number> = {
    knight: 0,
    victoryPoint: 0,
    roadBuilding: 0,
    yearOfPlenty: 0,
    monopoly: 0
  };
  const player = state.playerStateById[playerId];
  if (!player) {
    return { ...emptyCounts };
  }

  const totalCounts = { ...emptyCounts };
  for (const card of player.devCards) {
    totalCounts[card] += 1;
  }
  const boughtCounts = { ...emptyCounts };
  for (const card of player.devCardsBoughtThisTurn) {
    boughtCounts[card] += 1;
  }

  if (player.devCardsPlayedThisTurn >= 1) {
    return { ...emptyCounts };
  }

  const playableCounts = { ...emptyCounts };
  for (const [card, total] of Object.entries(totalCounts)) {
    if (card === "victoryPoint") {
      continue;
    }
    const bought = boughtCounts[card as DevCardType] ?? 0;
    const playable = total - bought;
    playableCounts[card as DevCardType] = playable > 0 ? playable : 0;
  }

  if (playableCounts.roadBuilding && (
    player.roadsRemaining <= 0 ||
    (board && !buildableEdges(state, board, playerId, { initialPlacement: false }).length)
  )) {
    playableCounts.roadBuilding = 0;
  }
  return playableCounts;
}

export function getYearOfPlentyResourceCount(state: GameState): number {
  return state.ruleset.bank.finite ? Math.min(2, state.bank.resources.length) : 2;
}

/** A draft can contain any legal prefix of the final bank withdrawal. */
export function validateYearOfPlentySelection(
  state: GameState,
  resources: readonly Resource[]
): { ok: true } | { ok: false; error: string } {
  if (
    !Array.isArray(resources) ||
    resources.length > getYearOfPlentyResourceCount(state) ||
    !resources.every((resource) => CARD_RESOURCES.includes(resource))
  ) {
    return { ok: false, error: "invalid-resources" };
  }
  if (state.ruleset.bank.finite) {
    const availableByResource: Record<string, number> = {};
    for (const resource of resources) {
      availableByResource[resource] =
        (availableByResource[resource] ?? 0) + 1;
    }
    for (const [resource, required] of Object.entries(availableByResource)) {
      const available = state.bank.resources.filter((r) => r === resource).length;
      if (available < required) {
        return { ok: false, error: "bank-empty" };
      }
    }
  }
  return { ok: true };
}

export function applyYearOfPlenty(
  state: GameState,
  playerId: string,
  resources: readonly Resource[]
): { ok: true } | { ok: false; error: string } {
  const player = state.playerStateById[playerId];
  if (!player) {
    return { ok: false, error: "unknown-player" };
  }
  if (!Array.isArray(resources) || resources.length !== getYearOfPlentyResourceCount(state)) {
    return { ok: false, error: "invalid-resources" };
  }
  const selection = validateYearOfPlentySelection(state, resources);
  if (!selection.ok) return selection;

  for (const resource of resources) {
    player.resources.push(resource);
    if (state.ruleset.bank.finite) {
      const index = state.bank.resources.indexOf(resource);
      if (index >= 0) {
        state.bank.resources.splice(index, 1);
      }
    }
  }
  return { ok: true };
}

export function applyMonopoly(
  state: GameState,
  playerId: string,
  resource: Resource
): { ok: true; resource: Resource; amountStolen: number } | { ok: false; error: string } {
  const player = state.playerStateById[playerId];
  if (!player) {
    return { ok: false, error: "unknown-player" };
  }
  // Payload arrives from the network; the Resource type is compile-time only.
  if (!CARD_RESOURCES.includes(resource)) {
    return { ok: false, error: "invalid-resource" };
  }

  let amountStolen = 0;
  for (const [otherId, other] of Object.entries(state.playerStateById)) {
    if (otherId === playerId) {
      continue;
    }
    const taken = other.resources.filter((r) => r === resource);
    if (taken.length > 0) {
      amountStolen += taken.length;
      player.resources.push(...taken);
      other.resources = other.resources.filter((r) => r !== resource);
    }
  }
  return { ok: true, resource, amountStolen };
}

export function applyKnight(
  state: GameState,
  playerId: string
): { ok: true } | { ok: false; error: string } {
  const player = state.playerStateById[playerId];
  if (!player) {
    return { ok: false, error: "unknown-player" };
  }
  player.knightsPlayed += 1;
  recomputeLargestArmy(state);
  checkAndApplyWin(state, playerId);
  return { ok: true };
}

export function applyRoadBuilding(
  state: GameState,
  board: BoardTopology,
  playerId: string,
  edgeIds: [string, string]
): { ok: true } | { ok: false; error: string } {
  const player = state.playerStateById[playerId];
  if (!player) {
    return { ok: false, error: "unknown-player" };
  }
  if (player.roadsRemaining < 2) {
    return { ok: false, error: "no-pieces-left" };
  }
  const [first, second] = edgeIds;
  if (first === second) {
    return { ok: false, error: "duplicate-road" };
  }

  const legal = buildableEdges(state, board, playerId, { initialPlacement: false });
  if (!legal.includes(first)) {
    return { ok: false, error: "illegal-road" };
  }

  const roadsAfterFirst = {
    ...state.roadsByEdgeId,
    [first]: playerId
  };
  const stateAfterFirst: GameState = {
    ...state,
    roadsByEdgeId: roadsAfterFirst
  };
  const legalAfterFirst = buildableEdges(stateAfterFirst, board, playerId, {
    initialPlacement: false
  });
  if (!legalAfterFirst.includes(second)) {
    return { ok: false, error: "illegal-road" };
  }

  state.roadsByEdgeId = {
    ...roadsAfterFirst,
    [second]: playerId
  };
  player.roadsRemaining -= 2;
  recomputeCaches(state, board);
  recomputeLongestRoad(state, board);
  checkAndApplyWin(state, playerId);
  return { ok: true };
}

export function playDevCard(
  state: GameState,
  playerId: string,
  card: DevCardType
): { ok: true } | { ok: false; error: string } {
  if (!canPlayDevCard(state, playerId, card)) {
    return { ok: false, error: "illegal-devcard" };
  }
  const player = state.playerStateById[playerId];
  if (!player) {
    return { ok: false, error: "unknown-player" };
  }
  const index = player.devCards.indexOf(card);
  if (index >= 0) {
    player.devCards.splice(index, 1);
  }
  if (card !== "victoryPoint") {
    player.devCardsPlayedThisTurn += 1;
  }
  return { ok: true };
}
