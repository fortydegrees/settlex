import { describe, it, expect } from "vitest";
import { createEmptyState } from "../core/state";
import { ResourceType, TileTypes } from "../types";
import { buildTopology } from "../core/topology";
import {
  createStandardDevDeck,
  buyDevCard,
  canPlayDevCard,
  getPlayableDevCardCounts,
  applyYearOfPlenty,
  validateYearOfPlentySelection,
  applyMonopoly,
  applyKnight,
  applyRoadBuilding
} from "./devCards";

describe("dev cards - deck", () => {
  it("creates a 25-card deck with standard counts", () => {
    const deck = createStandardDevDeck();
    expect(deck).toHaveLength(25);
    expect(deck.filter((c) => c === "knight")).toHaveLength(14);
    expect(deck.filter((c) => c === "victoryPoint")).toHaveLength(5);
    expect(deck.filter((c) => c === "roadBuilding")).toHaveLength(2);
    expect(deck.filter((c) => c === "yearOfPlenty")).toHaveLength(2);
    expect(deck.filter((c) => c === "monopoly")).toHaveLength(2);
  });
});

describe("Year of Plenty selections", () => {
  it("accepts a partial pick, reserves each copy once, and spends nothing until confirmation", () => {
    const state = createEmptyState(["0"]);
    state.bank.resources = [ResourceType.ORE, ResourceType.WOOD];
    expect(validateYearOfPlentySelection(state, [])).toEqual({ ok: true });
    expect(validateYearOfPlentySelection(state, [ResourceType.ORE])).toEqual({ ok: true });
    expect(validateYearOfPlentySelection(state, [ResourceType.ORE, ResourceType.ORE]).ok).toBe(false);
    expect(applyYearOfPlenty(state, "0", [ResourceType.ORE]).ok).toBe(false);
    expect(state.bank.resources).toEqual([ResourceType.ORE, ResourceType.WOOD]);
  });
});

describe("dev cards - purchase", () => {
  it("buys a card when resources are sufficient", () => {
    const state = createEmptyState(["0"]);
    state.devDeck = ["knight"];
    state.playerStateById["0"].resources = [
      ResourceType.SHEEP,
      ResourceType.WHEAT,
      ResourceType.ORE
    ];

    const result = buyDevCard(state, "0");

    expect(result.ok).toBe(true);
    expect(state.devDeck).toHaveLength(0);
    expect(state.playerStateById["0"].devCards).toEqual(["knight"]);
  });

  it("returns the bought dev card type on success", () => {
    const state = createEmptyState(["0"]);
    state.devDeck = ["knight"];
    state.playerStateById["0"].resources = [
      ResourceType.SHEEP,
      ResourceType.WHEAT,
      ResourceType.ORE
    ];

    expect(buyDevCard(state, "0")).toEqual({
      ok: true,
      cardType: "knight"
    });
  });

  it("rejects purchase when dev cards are disabled", () => {
    const state = createEmptyState(["0"]);
    state.ruleset.devCardsEnabled = false;
    state.devDeck = ["knight"];
    state.playerStateById["0"].resources = [
      ResourceType.SHEEP,
      ResourceType.WHEAT,
      ResourceType.ORE
    ];

    expect(buyDevCard(state, "0")).toEqual({
      ok: false,
      error: "dev-cards-disabled"
    });
  });

  it("rejects purchase for unknown player", () => {
    const state = createEmptyState(["0"]);
    state.devDeck = ["knight"];

    expect(buyDevCard(state, "2")).toEqual({
      ok: false,
      error: "unknown-player"
    });
  });

  it("rejects purchase when deck is empty", () => {
    const state = createEmptyState(["0"]);
    state.devDeck = [];
    state.playerStateById["0"].resources = [
      ResourceType.SHEEP,
      ResourceType.WHEAT,
      ResourceType.ORE
    ];

    expect(buyDevCard(state, "0")).toEqual({
      ok: false,
      error: "deck-empty"
    });
  });

  it("rejects purchase when resources are insufficient", () => {
    const state = createEmptyState(["0"]);
    state.devDeck = ["knight"];
    state.playerStateById["0"].resources = [ResourceType.SHEEP, ResourceType.WHEAT];

    expect(buyDevCard(state, "0")).toEqual({
      ok: false,
      error: "insufficient-resources"
    });
  });
});
const tiles = [
  {
    coordinate: [0, 0, 0] as [number, number, number],
    type: TileTypes.LAND,
    tile: {
      id: 1,
      resource: ResourceType.WOOD,
      number: 8,
      nodes: { NORTH: 1, SOUTH: 2, SOUTHEAST: 3 },
      edges: {
        EAST: [1, 2] as [number, number],
        WEST: [1, 3] as [number, number]
      }
    }
  }
];

const board = buildTopology(tiles);
const chainBoard = buildTopology([
  {
    coordinate: [0, 0, 0] as [number, number, number],
    type: TileTypes.LAND,
    tile: {
      id: 2,
      resource: ResourceType.WOOD,
      number: 6,
      nodes: { NORTH: 1, SOUTH: 2, SOUTHEAST: 3 },
      edges: {
        EAST: [1, 2] as [number, number],
        SOUTH: [2, 3] as [number, number]
      }
    }
  }
]);

it("prevents playing more than one dev card per turn", () => {
  const state = createEmptyState(["0"]);
  state.playerStateById["0"].devCards = ["knight"];
  state.playerStateById["0"].devCardsPlayedThisTurn = 1;

  expect(canPlayDevCard(state, "0", "knight")).toBe(false);
});

it("prevents playing a dev card bought this turn", () => {
  const state = createEmptyState(["0"]);
  state.playerStateById["0"].devCards = ["knight"];
  state.playerStateById["0"].devCardsBoughtThisTurn = ["knight"];

  expect(canPlayDevCard(state, "0", "knight")).toBe(false);
});

it("allows playing an older dev card when a new copy was bought this turn", () => {
  const state = createEmptyState(["0"]);
  state.playerStateById["0"].devCards = ["knight", "knight"];
  state.playerStateById["0"].devCardsBoughtThisTurn = ["knight"];

  expect(canPlayDevCard(state, "0", "knight")).toBe(true);
});

it("counts playable dev cards by type, excluding cards bought this turn", () => {
  const state = createEmptyState(["0"]);
  state.playerStateById["0"].devCards = ["knight", "knight", "monopoly"];
  state.playerStateById["0"].devCardsBoughtThisTurn = ["knight"];

  const playable = getPlayableDevCardCounts(state, "0");

  expect(playable.knight).toBe(1);
  expect(playable.monopoly).toBe(1);
  expect(playable.yearOfPlenty).toBe(0);
  expect(playable.victoryPoint).toBe(0);
});

it("counts zero playable dev cards after one is played this turn", () => {
  const state = createEmptyState(["0"]);
  state.playerStateById["0"].devCards = ["knight", "monopoly"];
  state.playerStateById["0"].devCardsPlayedThisTurn = 1;

  const playable = getPlayableDevCardCounts(state, "0");

  expect(playable.knight).toBe(0);
  expect(playable.monopoly).toBe(0);
});

it("only offers Road Building when the player can place a free road", () => {
  const state = createEmptyState(["0"]);
  const player = state.playerStateById["0"];
  player.devCards = ["roadBuilding"];
  expect(getPlayableDevCardCounts(state, "0", chainBoard).roadBuilding).toBe(0);
  state.buildingsByNodeId[1] = { ownerId: "0", type: "settlement" };
  expect(getPlayableDevCardCounts(state, "0", chainBoard).roadBuilding).toBe(1);
  player.roadsRemaining = 0;
  expect(getPlayableDevCardCounts(state, "0", chainBoard).roadBuilding).toBe(0);
});

it("year of plenty takes two resources if bank has them", () => {
  const state = createEmptyState(["0"]);
  state.bank.resources = [ResourceType.WOOD, ResourceType.BRICK];
  const result = applyYearOfPlenty(state, "0", [ResourceType.WOOD, ResourceType.BRICK]);
  expect(result.ok).toBe(true);
  expect(state.playerStateById["0"].resources).toEqual([ResourceType.WOOD, ResourceType.BRICK]);
});

it("year of plenty allows taking two of the same resource when both are available", () => {
  const state = createEmptyState(["0"]);
  state.bank.resources = [ResourceType.WOOD, ResourceType.WOOD];

  const result = applyYearOfPlenty(state, "0", [ResourceType.WOOD, ResourceType.WOOD]);

  expect(result.ok).toBe(true);
  expect(state.playerStateById["0"].resources).toEqual([
    ResourceType.WOOD,
    ResourceType.WOOD
  ]);
  expect(state.bank.resources).toEqual([]);
});

it("year of plenty rejects payloads that are not exactly two resources", () => {
  const state = createEmptyState(["0"]);
  state.bank.resources = [
    ResourceType.ORE,
    ResourceType.ORE,
    ResourceType.ORE
  ];

  const result = applyYearOfPlenty(state, "0", [
    ResourceType.ORE,
    ResourceType.ORE,
    ResourceType.ORE
  ] as never);

  expect(result.ok).toBe(false);
  expect(state.playerStateById["0"].resources).toEqual([]);
  expect(state.bank.resources).toHaveLength(3);
});

it("year of plenty allows a single resource when the finite bank has only one card", () => {
  const state = createEmptyState(["0"]);
  state.bank.resources = [ResourceType.SHEEP];

  const result = applyYearOfPlenty(state, "0", [ResourceType.SHEEP]);

  expect(result.ok).toBe(true);
  expect(state.playerStateById["0"].resources).toEqual([ResourceType.SHEEP]);
  expect(state.bank.resources).toEqual([]);
});

it("year of plenty rejects taking fewer than two when the bank can supply two", () => {
  const state = createEmptyState(["0"]);
  state.bank.resources = [ResourceType.WOOD, ResourceType.BRICK];

  const result = applyYearOfPlenty(state, "0", [ResourceType.WOOD] as never);

  expect(result.ok).toBe(false);
  expect(state.playerStateById["0"].resources).toEqual([]);
  expect(state.bank.resources).toHaveLength(2);
});

it("year of plenty rejects non-card resource identifiers", () => {
  const state = createEmptyState(["0"]);
  state.bank.resources = [ResourceType.WOOD, ResourceType.BRICK];

  const result = applyYearOfPlenty(state, "0", [
    ResourceType.GOLD,
    ResourceType.GOLD
  ] as never);

  expect(result.ok).toBe(false);
  expect(state.playerStateById["0"].resources).toEqual([]);
});

it("monopoly transfers resources from other players", () => {
  const state = createEmptyState(["0", "1"]);
  state.playerStateById["1"].resources = [ResourceType.WOOD, ResourceType.WOOD];
  const result = applyMonopoly(state, "0", ResourceType.WOOD);
  expect(result.ok).toBe(true);
  expect(state.playerStateById["0"].resources).toEqual([ResourceType.WOOD, ResourceType.WOOD]);
  expect(state.playerStateById["1"].resources).toEqual([]);
});

it("monopoly is a no-op when no opponents have the chosen resource", () => {
  const state = createEmptyState(["0", "1", "2"]);
  state.playerStateById["1"].resources = [ResourceType.WHEAT];
  state.playerStateById["2"].resources = [ResourceType.BRICK];

  const result = applyMonopoly(state, "0", ResourceType.WOOD);

  expect(result.ok).toBe(true);
  expect(state.playerStateById["0"].resources).toEqual([]);
  expect(state.playerStateById["1"].resources).toEqual([ResourceType.WHEAT]);
  expect(state.playerStateById["2"].resources).toEqual([ResourceType.BRICK]);
});

it("returns monopoly summary data", () => {
  const state = createEmptyState(["0", "1", "2"]);
  state.playerStateById["1"].resources = [ResourceType.WOOD, ResourceType.WOOD];
  state.playerStateById["2"].resources = [ResourceType.WOOD];

  expect(applyMonopoly(state, "0", ResourceType.WOOD)).toEqual({
    ok: true,
    resource: ResourceType.WOOD,
    amountStolen: 3
  });
});

it("monopoly rejects a resource that is not a card resource", () => {
  const state = createEmptyState(["0", "1"]);
  state.playerStateById["1"].resources = [ResourceType.WOOD];

  // The payload arrives from the network; the Resource type is compile-time only.
  for (const payload of [undefined, null, "Gold", { junk: true }]) {
    expect(applyMonopoly(state, "0", payload as never)).toEqual({
      ok: false,
      error: "invalid-resource"
    });
  }
  expect(state.playerStateById["0"].resources).toEqual([]);
  expect(state.playerStateById["1"].resources).toEqual([ResourceType.WOOD]);
});

it("knight increments knightsPlayed", () => {
  const state = createEmptyState(["0"]);
  const result = applyKnight(state, "0");
  expect(result.ok).toBe(true);
  expect(state.playerStateById["0"].knightsPlayed).toBe(1);
});

it("road building rejects duplicate edges", () => {
  const state = createEmptyState(["0"]);
  state.buildingsByNodeId[1] = { ownerId: "0", type: "settlement" };
  const result = applyRoadBuilding(state, board, "0", ["1,2", "1,2"]);
  expect(result.ok).toBe(false);
});

it("road building places two distinct roads when legal", () => {
  const state = createEmptyState(["0"]);
  state.buildingsByNodeId[1] = { ownerId: "0", type: "settlement" };
  const result = applyRoadBuilding(state, board, "0", ["1,2", "1,3"]);
  expect(result.ok).toBe(true);
  expect(state.roadsByEdgeId["1,2"]).toBe("0");
  expect(state.roadsByEdgeId["1,3"]).toBe("0");
});

it("road building allows chaining the second road", () => {
  const state = createEmptyState(["0"]);
  state.buildingsByNodeId[1] = { ownerId: "0", type: "settlement" };
  const result = applyRoadBuilding(state, chainBoard, "0", ["1,2", "2,3"]);
  expect(result.ok).toBe(true);
  expect(state.roadsByEdgeId["1,2"]).toBe("0");
  expect(state.roadsByEdgeId["2,3"]).toBe("0");
});

it("road building leaves state unchanged when the second road is illegal", () => {
  const state = createEmptyState(["0"]);
  state.buildingsByNodeId[1] = { ownerId: "0", type: "settlement" };
  const before = structuredClone(state);

  const result = applyRoadBuilding(state, chainBoard, "0", ["1,2", "1,3"]);

  expect(result).toEqual({ ok: false, error: "illegal-road" });
  expect(state).toEqual(before);
});

it("road building validates against a staged road map", () => {
  const state = createEmptyState(["0"]);
  state.buildingsByNodeId[1] = { ownerId: "0", type: "settlement" };
  Object.freeze(state.roadsByEdgeId);

  const result = applyRoadBuilding(state, chainBoard, "0", ["1,2", "2,3"]);

  expect(result).toEqual({ ok: true });
  expect(state.roadsByEdgeId).toEqual({ "1,2": "0", "2,3": "0" });
});

it("year of plenty fails when bank lacks a requested resource", () => {
  const state = createEmptyState(["0"]);
  state.bank.resources = [ResourceType.WOOD];
  const result = applyYearOfPlenty(state, "0", [ResourceType.WOOD, ResourceType.BRICK]);
  expect(result.ok).toBe(false);
  expect(state.playerStateById["0"].resources).toEqual([]);
});
