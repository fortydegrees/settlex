import { describe, expect, it, vi } from "vitest";
import { CreateGameReducer, InitializeGame } from "boardgame.io/dist/cjs/internal.js";
import { createCatanGame } from "../../lib/game-runtime/Game.js";
import { buildLlmDecision } from "../bots/llm/decision.js";
import { LlmBotManager } from "../bots/llm/LlmBotManager.js";

const game = {
  ...createCatanGame({ includeDebugMoves: false, includeEffects: false }),
  seed: "llm-decision"
};
const reduce = CreateGameReducer({ game, isClient: false });

function initialize() {
  return InitializeGame({ game, numPlayers: 2 });
}

function submit(state, playerID, move, args = []) {
  return reduce(state, { type: "MAKE_MOVE", payload: { type: move, args, playerID } });
}

function getMainState(stage = "postRoll") {
  const state = structuredClone(initialize());
  const { G, ctx } = state;
  ctx.phase = "main";
  ctx.activePlayers = { "0": stage };
  G.core.phase = "normal";
  G.core.turn.phase = stage;
  G.core.turn.hasRolled = stage !== "preRoll";
  G.core.ruleset.friendlyRobber.enabled = false;
  return state;
}

function expectMovesAccepted(state, playerId, choices) {
  expect(choices.length).toBeGreaterThan(0);
  for (const { move, args, label } of choices) {
    const result = submit(state, playerId, move, args);
    expect(result._stateID, label).toBe(state._stateID + 1);
  }
}

describe("LLM duel decisions", () => {
  it("starts through ready-up and offers valid setup settlements and attached roads", () => {
    const initial = initialize();
    const ready = buildLlmDecision(initial, "1");
    expect(ready.choices.map(({ move }) => move)).toEqual(["readyUp"]);
    const waiting = submit(initial, "1", "readyUp");
    expect(buildLlmDecision(waiting, "1").choices).toEqual([]);
    const settlementState = submit(waiting, "0", "readyUp");
    const actor = settlementState.ctx.currentPlayer;
    const { board, choices } = buildLlmDecision(settlementState, actor);
    expect(choices).toHaveLength(settlementState.G.coreTopology.landNodeIds.length);
    expect(choices.every(({ move }) => move === "placeSettlement")).toBe(true);
    expectMovesAccepted(settlementState, actor, choices);

    const roadState = submit(settlementState, actor, choices[0].move, choices[0].args);
    const next = buildLlmDecision(roadState, actor);
    expect(next.board).toEqual(board);
    expect(next.choices.length).toBeGreaterThan(1);
    expect(next.choices.every(({ move, args }) =>
      move === "placeRoad" && args[0].split(",").includes(String(choices[0].args[0]))
    )).toBe(true);
    expectMovesAccepted(roadState, actor, next.choices);
    expect(buildLlmDecision(roadState, "1").choices).toEqual([]);
  });

  it("labels each opening node with the adjacent resources, rolls and port", () => {
    let state = initialize();
    state = submit(state, "0", "readyUp");
    state = submit(state, "1", "readyUp");
    const { choices } = buildLlmDecision(state, state.ctx.currentPlayer);
    const topology = state.G.coreTopology;
    const portNodes = Object.keys(topology.portsByNodeId).map(Number);
    const portChoice = choices.find(({ args }) => portNodes.includes(args[0]));
    expect(portChoice.label).toMatch(/port/i);
    const portResource = topology.portsByNodeId[portChoice.args[0]];
    expect(portChoice.label).toContain(portResource === "Any" ? "3:1" : `2:1 ${portResource}`);

    for (const { args: [nodeId], label } of choices) {
      const adjacent = topology.tiles.filter(({ type, tile }) =>
        type === "Land" && Object.values(tile.nodes).includes(nodeId)
      );
      for (const { tile: { resource, number } } of adjacent) {
        expect(label).toContain(number > 0 ? `${resource} ${number}` : resource);
      }
      expect(label.length).toBeLessThan(110);
    }
  });

  it("continues from opening placements through a legal main-phase turn", () => {
    let state = initialize();
    state = submit(state, "0", "readyUp");
    state = submit(state, "1", "readyUp");

    for (let i = 0; i < 8; i++) {
      const actor = state.ctx.currentPlayer;
      const [next] = buildLlmDecision(state, actor).choices;
      expect(next.move).toBe(i % 2 === 0 ? "placeSettlement" : "placeRoad");
      state = submit(state, actor, next.move, next.args);
    }

    const actor = state.ctx.currentPlayer;
    expect(state.ctx.phase).toBe("main");
    state = submit(state, actor, "rollDice");
    const { choices } = buildLlmDecision(state, actor);
    expectMovesAccepted(state, actor, choices);
  });

  it("advertises only the consecutive opening pairs available to the active seat", () => {
    let state = initialize();
    expect(buildLlmDecision(state, "0")).not.toHaveProperty("opening");
    state = submit(state, "0", "readyUp");
    state = submit(state, "1", "readyUp");

    for (const [actor, maxPairs] of [["0", 1], ["1", 2], ["1", 1], ["0", 1]]) {
      const decision = buildLlmDecision(state, actor);
      expect(decision.opening?.maxPairs).toBe(maxPairs);
      expect(buildLlmDecision(state, actor === "0" ? "1" : "0")).not.toHaveProperty("opening");
      expect(decision.opening.sites.map(([nodeId]) => nodeId))
        .toEqual(decision.choices.map(({ args: [nodeId] }) => nodeId));

      for (const [nodeId, roadTo] of decision.opening.sites) {
        const roadState = submit(state, actor, "placeSettlement", [nodeId]);
        const roads = buildLlmDecision(roadState, actor);
        expect(roads).not.toHaveProperty("opening");
        const roadEdges = roadTo.map((end) => [nodeId, end].sort((a, b) => a - b).join(","));
        expect(new Set(roadEdges)).toEqual(new Set(roads.choices.map(({ args }) => args[0])));
        expect(roadTo).toEqual([...roadTo].sort((a, b) => a - b));
        for (const edge of roadEdges) {
          const afterRoad = submit(roadState, actor, "placeRoad", [edge]);
          expect(afterRoad.G.core.roadsByEdgeId[edge]).toBe(actor);
        }
      }

      const [[nodeId, [roadTo]]] = decision.opening.sites;
      state = submit(state, actor, "placeSettlement", [nodeId]);
      state = submit(state, actor, "placeRoad", [[nodeId, roadTo].sort((a, b) => a - b).join(",")]);
    }
    expect(state.ctx.phase).toBe("main");
    expect(buildLlmDecision(state, state.ctx.currentPlayer)).not.toHaveProperty("opening");
  });

  it("limits consecutive pairs when only one setup road remains", () => {
    let state = initialize();
    state = submit(state, "0", "readyUp");
    state = submit(state, "1", "readyUp");
    for (const move of ["placeSettlement", "placeRoad"]) {
      const [choice] = buildLlmDecision(state, "0").choices;
      expect(choice.move).toBe(move);
      state = submit(state, "0", move, choice.args);
    }
    state = structuredClone(state);
    const { core } = state.G;
    core.playerStateById["1"].roadsRemaining = core.ruleset.pieceLimits.roads - 1;
    expect(buildLlmDecision(state, "1").opening).toHaveProperty("maxPairs", 1);
  });

  it("filters occupied edges from a site's opening directions", () => {
    let state = initialize();
    state = submit(state, "0", "readyUp");
    state = structuredClone(submit(state, "1", "readyUp"));
    const edgeId = state.G.coreTopology.edgeIds[0];
    const [nodeId, blockedEndpoint] = state.G.coreTopology.edgeNodes[edgeId];
    state.G.core.roadsByEdgeId[edgeId] = "1";

    const actor = state.ctx.currentPlayer;
    const decision = buildLlmDecision(state, actor);
    const [, roadTo] = decision.opening.sites.find(([id]) => id === nodeId);
    expect(roadTo).not.toContain(blockedEndpoint);
    expect(roadTo).toHaveLength(state.G.coreTopology.nodeEdges[nodeId].length - 1);
  });

  it("leaves pre-roll dev cards selectable when legal", () => {
    const state = getMainState("preRoll");
    state.G.core.playerStateById["0"].devCards = ["victoryPoint", "knight", "monopoly", "roadBuilding"];
    state.G.core.playerStateById["0"].devCardsBoughtThisTurn = ["monopoly"];
    const { choices } = buildLlmDecision(state, "0");
    expect(choices.map(({ move, args }) => [move, args])).toEqual([
      ["rollDice", []], ["playDevCardStart", ["knight"]]
    ]);
    expectMovesAccepted(state, "0", choices);
  });

  it("shows the actual remaining stock of the resource given in each trade", () => {
    const state = getMainState();
    const player = state.G.core.playerStateById["0"];
    player.resources = ["Wood", "Wood", "Wood", "Wood", "Brick", "Brick", "Brick", "Brick", "Brick"];
    state.G.core.bank.resources = ["Wood", "Brick", "Ore"];
    const trades = buildLlmDecision(state, "0").choices.filter(choice => choice.move === "maritimeTrade");
    expect(trades.map(choice => choice.label)).toEqual(expect.arrayContaining([
      "Trade 4 Wood for 1 Ore (0 Wood left)",
      "Trade 4 Wood for 1 Wood (1 Wood left)",
      "Trade 4 Brick for 1 Ore (1 Brick left)",
    ]));
    for (const { label, move, args } of trades) {
      const next = submit(state, "0", move, args);
      expect(next._stateID).toBe(state._stateID + 1);
      const given = args[0].give[0];
      const cardsLeft = next.G.core.playerStateById["0"].resources.filter(card => card === given).length;
      expect(label).toContain(`(${cardsLeft} ${given} left)`);
    }
  });

  it("offers funded builds, development purchases and individual legal port exchanges", () => {
    const state = getMainState();
    const { core, coreTopology } = state.G;
    const portNode = Number(Object.keys(coreTopology.portsByNodeId)[0]);
    const portResource = coreTopology.portsByNodeId[portNode];
    core.buildingsByNodeId[portNode] = { ownerId: "0", type: "settlement" };
    core.playerStateById["0"].resources = [
      "Wood", "Wood", "Wood", "Wood", "Brick", "Sheep", "Wheat", "Wheat", "Ore", "Ore", "Ore"
    ];
    core.bank.resources = core.bank.resources.filter((resource) => resource !== "Brick");
    const { choices } = buildLlmDecision(state, "0");
    expect(choices).toEqual(buildLlmDecision(structuredClone(state), "0").choices);
    expect(choices.map(({ move }) => move)).toEqual(expect.arrayContaining([
      "placeRoad", "placeCity", "buyDevCard", "maritimeTrade", "endTurn"
    ]));
    expect(choices.some(({ move }) => move === "placeSettlement")).toBe(false);
    const trades = choices.filter(({ move }) => move === "maritimeTrade");
    expect(trades.every(({ args }) => args[0].receive[0] !== "Brick")).toBe(true);
    const woodTrade = trades.find(({ args }) => args[0].give[0] === "Wood");
    expect(woodTrade.args[0].give).toHaveLength(portResource === "Wood" ? 2 : portResource === "Any" ? 3 : 4);
    expectMovesAccepted(state, "0", choices);
  });

  it("shows unpaid geometry and port rates only to the active post-roll seat", () => {
    const state = getMainState();
    const { core, coreTopology: topology } = state.G;
    const player = core.playerStateById["0"];
    const ports = Object.entries(topology.portsByNodeId);
    const home = Number(ports.find(([, type]) => type === "Any")[0]);
    const woodPort = Number(ports.find(([, type]) => type === "Wood")[0]);
    const middle = topology.nodeNeighbors[home].find(node => !topology.portsByNodeId[node]);
    const blocked = [home, woodPort, ...topology.nodeNeighbors[woodPort]];
    const candidate = topology.nodeNeighbors[middle].find(node => !blocked.includes(node));
    const edge = (first, second) => [first, second].sort((a, b) => a - b).join(",");
    const ownRoads = [edge(home, middle), edge(middle, candidate)];
    core.buildingsByNodeId[home] = { ownerId: "0", type: "settlement" };
    core.buildingsByNodeId[woodPort] = { ownerId: "0", type: "city" };
    for (const road of ownRoads) core.roadsByEdgeId[road] = "0";
    player.resources = [];

    const decision = buildLlmDecision(state, "0");
    const { targetsBeforePayment, maritimeRates } = decision.planning;
    expect(targetsBeforePayment.settlement).toEqual([candidate]);
    expect(targetsBeforePayment.city).toEqual([home]);
    expect(targetsBeforePayment.road).toContain(topology.nodeEdges[home].find(id => !ownRoads.includes(id)));
    expect(targetsBeforePayment.road.some(id => ownRoads.includes(id))).toBe(false);
    expect(maritimeRates).toEqual({ Wood: 2, Brick: 3, Sheep: 3, Wheat: 3, Ore: 3 });
    expect(buildLlmDecision(state, "1")).not.toHaveProperty("planning");
    expect(buildLlmDecision(getMainState("preRoll"), "0")).not.toHaveProperty("planning");

    const extension = topology.nodeEdges[candidate].find(id =>
      topology.edgeNodes[id].every(node => ![home, middle, woodPort].includes(node)));
    expect(targetsBeforePayment.road).toContain(extension);
    const cut = structuredClone(state);
    cut.G.core.buildingsByNodeId[candidate] = { ownerId: "1", type: "settlement" };
    const cutTargets = buildLlmDecision(cut, "0").planning.targetsBeforePayment;
    expect(cutTargets.road).not.toContain(extension);
    expect(cutTargets).not.toHaveProperty("settlement");

    player.resources = ["Wood", "Brick"];
    const funded = buildLlmDecision(state, "0");
    expect(funded.planning.targetsBeforePayment).not.toHaveProperty("road");
    expect(funded.choices.filter(({ move }) => move === "placeRoad").map(({ args }) => args[0]))
      .toEqual(targetsBeforePayment.road);
    player.resources = [];
    player.roadsRemaining = 0;
    player.citiesRemaining = 0;
    player.settlementsRemaining = 0;
    expect(buildLlmDecision(state, "0").planning.targetsBeforePayment).toEqual({});
  });

  function discardState(resources) {
    const state = getMainState("robberDiscard");
    const { ctx, G } = state;
    ctx.activePlayers = { "1": "robberDiscard" };
    G.core.turn.pendingDiscards = ["1"];
    G.core.ruleset.discardLimit = 9;
    G.core.playerStateById["1"].resources = resources;
    for (const resource of resources) {
      const index = G.core.bank.resources.indexOf(resource);
      G.core.bank.resources.splice(index, 1);
    }
    return state;
  }

  const cityPreservingHand = [
    "Wood", "Brick", "Sheep", "Sheep", "Wheat", "Wheat", "Ore", "Ore", "Ore", "Ore"
  ];

  function managerForDiscard(discardCounts) {
    const getConfig = vi.fn(() => ({ key: "llm-openai" }));
    const requestChoice = vi.fn(async () => ({ discardCounts }));
    const manager = new LlmBotManager({ getConfig, requestChoice });
    return { manager, getConfig, requestChoice };
  }

  it("offers the full discard decision compactly to the eligible seat outside its turn", () => {
    const state = discardState(["Wood", "Brick", "Sheep", "Wheat", "Ore"]
      .flatMap((resource) => Array(10).fill(resource)));
    expect(buildLlmDecision(state, "1")).toMatchObject({
      choices: [],
      discard: { requiredCount: 25, availableCounts: [10, 10, 10, 10, 10] }
    });
    expect(buildLlmDecision(state, "0").discard).toBeUndefined();
  });

  it("can enact the only city-preserving discard in a ten-card hand", async () => {
    const state = discardState(cityPreservingHand);
    const { manager, requestChoice } = managerForDiscard([1, 1, 2, 0, 1]);

    const [move] = await manager.chooseMoves(state, "1", "discard-duel", "llm-openai");
    expect(requestChoice.mock.calls[0][1]).toMatchObject({
      discard: { requiredCount: 5, availableCounts: [1, 1, 2, 2, 4] }
    });
    expect(requestChoice.mock.calls[0][1]).not.toHaveProperty("choices");
    expect(move).toEqual({
      move: "discardResources", args: [["Wood", "Brick", "Sheep", "Sheep", "Ore"]]
    });
    const next = submit(state, "1", move.move, move.args);
    expect(next._stateID).toBe(state._stateID + 1);
    expect(next.G.core.playerStateById["1"].resources).toEqual(["Wheat", "Wheat", "Ore", "Ore", "Ore"]);
  });

  it.each([
    ["wrong total", [0, 1, 2, 0, 1]],
    ["unowned cards", [2, 0, 2, 0, 1]],
    ["negative count", [-1, 1, 2, 1, 2]],
    ["fractional count", [0.5, 0.5, 2, 1, 1]],
    ["a short vector", [1, 1, 2, 1]],
    ["a long vector", [1, 1, 2, 0, 1, 0]],
    ["a sparse vector", new Array(5)]
  ])("rejects a discard with %s before dispatch", async (_label, counts) => {
    const { manager } = managerForDiscard(counts);
    await expect(manager.chooseMoves(discardState(cityPreservingHand), "1", "discard-duel", "llm-openai"))
      .rejects.toMatchObject({ code: "illegal-choice" });
  });

  it("uses no provider call when a discard has only one legal result", async () => {
    const state = discardState(Array(10).fill("Wheat"));
    const { manager, getConfig, requestChoice } = managerForDiscard();
    const [move] = await manager.chooseMoves(state, "1", "discard-duel", "llm-openai");
    expect(move).toEqual({ move: "discardResources", args: [Array(5).fill("Wheat")] });
    expectMovesAccepted(state, "1", [move]);
    expect(getConfig).not.toHaveBeenCalled();
    expect(requestChoice).not.toHaveBeenCalled();
  });

  it("models friendly-robber blocking and the public victim of a valid tile", () => {
    const state = getMainState("moveRobber");
    const { core, coreTopology } = state.G;
    const tile = coreTopology.tiles.find(({ type, tile }) => type === "Land" && tile.id !== core.robberTileId).tile;
    core.turn.phase = "robberMove";
    core.buildingsByNodeId[Object.values(tile.nodes)[0]] = { ownerId: "1", type: "settlement" };
    core.playerStateById["1"].resources = ["Ore"];
    core.ruleset.friendlyRobber.enabled = true;
    const blocked = buildLlmDecision(state, "0").choices;
    expect(blocked.some(({ args }) => args[0] === tile.id)).toBe(false);

    core.ruleset.friendlyRobber.enabled = false;
    const { choices } = buildLlmDecision(state, "0");
    const target = choices.find(({ args }) => args[0] === tile.id);
    expect(target.label).toMatch(/steal.*1/i);
    expect(choices.every(({ move, args }) => move === "moveRobber" && args[0] !== core.robberTileId)).toBe(true);
    expectMovesAccepted(state, "0", choices);
  });

  it("offers only valid Year of Plenty selections from a depleted bank", () => {
    const state = getMainState("preRoll");
    const player = state.G.core.playerStateById["0"];
    player.devCards = ["yearOfPlenty"];
    const choiceState = submit(state, "0", "playDevCardStart", ["yearOfPlenty"]);
    for (const bank of [["Wood"], [], ["Wood", "Brick", "Brick"]]) {
      const next = structuredClone(choiceState);
      next.G.core.bank.resources = bank;
      const { choices } = buildLlmDecision(next, "0");
      expect(choices.map(({ args }) => args[0])).toEqual(
        bank.length < 2 ? [bank] : [["Wood", "Brick"], ["Brick", "Brick"]]
      );
      expectMovesAccepted(next, "0", choices);
    }
  });

  it("offers a Monopoly resource independent of hidden opponent cards", () => {
    const state = getMainState();
    state.G.core.playerStateById["0"].devCards = ["monopoly"];
    const choiceState = submit(state, "0", "playDevCardStart", ["monopoly"]);
    const before = buildLlmDecision(choiceState, "0");
    expect(before.choices.map(({ args }) => args[0])).toEqual(["Wood", "Brick", "Sheep", "Wheat", "Ore"]);
    const changed = structuredClone(choiceState);
    changed.G.core.playerStateById["1"].resources = ["Ore", "Ore"];
    expect(buildLlmDecision(changed, "0").choices).toEqual(before.choices);
    expectMovesAccepted(changed, "0", before.choices);
  });

  it("offers free legal roads and makes declining the remainder possible", () => {
    const state = getMainState("preRoll");
    const nodeId = state.G.coreTopology.landNodeIds[0];
    state.G.core.buildingsByNodeId[nodeId] = { ownerId: "0", type: "settlement" };
    state.G.core.playerStateById["0"].devCards = ["roadBuilding"];
    const roadState = submit(state, "0", "playDevCardStart", ["roadBuilding"]);
    const { choices } = buildLlmDecision(roadState, "0");
    expect(choices.map(({ move }) => move)).toEqual(expect.arrayContaining([
      "placeRoadFromDevCard", "cancelDevCardPlay"
    ]));
    expect(choices.some(({ move }) => move === "endTurn")).toBe(false);
    expectMovesAccepted(roadState, "0", choices);
  });

  it("drops malformed event fields and limits the history to recent game events", () => {
    const state = getMainState();
    const { G } = state;
    G.gameLog = [
      ...Array.from({ length: 40 }, (_, i) => ({
        type: "roll", actorId: "0", turn: i, data: { total: 8 }
      })),
      {
        type: "roll", actorId: "1", data: { total: { secret: "untrusted event data" } }
      },
      {
        type: "build:road", actorId: "1", data: { edgeId: "untrusted event data" }
      },
      { type: "chat", actorId: "1", data: { message: "untrusted event data" } }
    ];
    const { events } = buildLlmDecision(state, "0").position;
    expect(events).toHaveLength(24);
    expect(events[0].turn).toBe(18);
    expect(JSON.stringify(events)).not.toContain("untrusted event data");
    expect(events.at(-3)).toMatchObject({ type: "roll", turn: 39, data: { total: 8 } });
  });

  it("keeps the observation invariant to hidden card identities, RNG and unrecognized log fields", () => {
    const state = getMainState("preRoll");
    const { G } = state;
    G.core.playerStateById["0"].resources = ["Wood", "Wood", "Brick"];
    G.core.playerStateById["0"].devCards = ["yearOfPlenty"];
    G.core.playerStateById["1"].resources = ["Ore", "Ore"];
    G.core.playerStateById["1"].devCards = ["victoryPoint"];
    G.gameLog = [
      { type: "chat", actorId: "1", data: { message: "private-prompt-injection" } },
      { type: "dev:buy", actorId: "1", data: { cardType: "victoryPoint" } },
      { type: "robber:steal", actorId: "1", data: { victimId: "0", resource: "Sheep" } },
      { type: "resource:gain", actorId: "1", data: { resources: { Wheat: 1, meta: "private" } } }
    ];
    const baseline = buildLlmDecision(state, "0");
    expect(baseline.position.self).toMatchObject({
      resources: { Wood: 2, Brick: 1 },
      devCards: { yearOfPlenty: 1 }
    });
    expect(baseline.position.opponents).toEqual([expect.objectContaining({
      id: "1", resourceCount: 2, devCardCount: 1, victoryPoints: 0
    })]);
    expect(baseline.position.events).toEqual([
      expect.objectContaining({ type: "dev:buy", data: {} }),
      expect.objectContaining({ type: "robber:steal", data: { victimId: "0", resource: "Sheep" } }),
      expect.objectContaining({ type: "resource:gain", data: { resources: { Wheat: 1 } } })
    ]);
    const changed = structuredClone(state);
    changed.G.core.playerStateById["1"].resources = ["Wheat", "Brick"];
    changed.G.core.playerStateById["1"].devCards = ["knight"];
    changed.G.core.playerStateById["1"].victoryPoints = 42;
    changed.G.core.devDeck.reverse();
    changed.G.core.bank.resources.reverse();
    changed.G.diceState = { secret: "new RNG seed" };
    changed.G.gameLog[1].data.cardType = "knight";
    changed.G.gameLog[1].data.metadata = "private-content";
    changed.G.gameLog[2].data.metadata = "private-content";
    expect(buildLlmDecision(changed, "0")).toEqual(baseline);
  });
});
