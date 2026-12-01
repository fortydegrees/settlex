import { describe, expect, it, vi } from "vitest";
import { buildableNodes, recomputeLargestArmy, recomputeLongestRoad } from "@settlehex/game-core";
import { CreateGameReducer, InitializeGame } from "boardgame.io/dist/cjs/internal.js";
import { createCatanGame } from "../../lib/game-runtime/Game.js";
import { LlmBotManager } from "../bots/llm/LlmBotManager.js";
import { buildLlmDecision } from "../bots/llm/decision.js";
import { prepareModelDecision } from "../bots/llm/protocol.js";

const game = {
  ...createCatanGame({ includeDebugMoves: false, includeEffects: false }),
  seed: "llm-post-roll-plans"
};
const reduce = CreateGameReducer({ game, isClient: false });
const botKey = "llm:openai:fixture";
const trade = {
  move: "maritimeTrade",
  args: [{ give: ["Wood", "Wood", "Wood", "Wood"], receive: ["Ore"] }]
};
const end = { move: "endTurn", args: [] };
const knight = { move: "playDevCardStart", args: ["knight"] };

function play(state, playerID, { move, args = [] }) {
  const next = reduce(state, { type: "MAKE_MOVE", payload: { type: move, args, playerID } });
  expect(next._stateID, move).toBe(state._stateID + 1);
  return next;
}

function rollToPostRoll(current) {
  const actor = current.ctx.currentPlayer;
  let state = play(current, actor, { move: "rollDice" });
  if (state.ctx.activePlayers[actor] === "moveRobber") {
    state = play(state, actor, buildLlmDecision(state, actor).choices[0]);
  }
  expect(state.ctx.activePlayers[actor]).toBe("postRoll");
  return state;
}

function position(resources) {
  let state = InitializeGame({ game, numPlayers: 2 });
  for (const player of ["0", "1"]) state = play(state, player, { move: "readyUp" });
  while (state.ctx.phase === "placement") {
    const actor = state.ctx.currentPlayer;
    const { choices, board } = buildLlmDecision(state, actor);
    const move = choices.find(({ move, args: [site] }) =>
      move === "placeRoad" || !board.portsByNodeId[site]
    );
    state = play(state, actor, move);
  }

  state = structuredClone(rollToPostRoll(state));
  const { core } = state.G;
  const hand = core.playerStateById["0"].resources;
  core.bank.resources.push(...hand);
  for (const resource of resources) {
    const index = core.bank.resources.indexOf(resource);
    expect(index).toBeGreaterThanOrEqual(0);
    core.bank.resources.splice(index, 1);
  }
  core.playerStateById["0"].resources = [...resources];
  return state;
}

function chooseWith(answers) {
  const request = vi.fn(async () => {
    throw new Error("unexpected provider request");
  });
  for (const answer of answers) request.mockResolvedValueOnce(answer);
  const selected = vi.fn();
  const manager = new LlmBotManager({
    logger: {},
    onMoveSelected: selected,
    getConfig: () => ({ provider: "openai" }),
    requestChoice: request
  });
  const choose = (state, actor = state.ctx.currentPlayer) =>
    manager.chooseMoves(state, actor, "match", botKey);
  return { request, choose, selected };
}

function upgrade(state, owner = "0") {
  const entry = Object.entries(state.G.core.buildingsByNodeId)
    .find(([, building]) => building.ownerId === owner);
  return { move: "placeCity", args: [Number(entry[0])] };
}

const cityTradeHand = ["Wood", "Wood", "Wood", "Wood", "Wheat", "Wheat", "Ore", "Ore"];

describe("hosted post-roll plans", () => {
  it.each([
    ["play the knight", "A1", knight],
    ["end the turn", "A2", end],
  ])("uses the single-choice response to %s when every legal move stops planning", async (_description, choiceID, expected) => {
    const state = position(["Brick"]);
    state.G.core.playerStateById["0"].devCards = ["knight"];
    const { choices, planning } = buildLlmDecision(state, "0");
    expect(choices.map(({ move, args }) => ({ move, args }))).toEqual([knight, end]);
    expect(planning.targetsBeforePayment.road.length).toBeGreaterThan(0);

    const { request, choose, selected } = chooseWith([]);
    request.mockImplementationOnce(async (_config, input) => {
      expect(input).not.toHaveProperty("turnPlan");
      const wire = prepareModelDecision(input);
      expect(wire.name).toBe("settlehex_choice");
      expect(JSON.parse(wire.input)).toEqual({
        board: expect.any(Object),
        position: expect.objectContaining({ stage: "postRoll" }),
        choices: choices.map(({ label }, index) => [`A${index + 1}`, label])
      });
      return { choiceID };
    });
    await expect(choose(state)).resolves.toEqual([expected]);
    expect(request).toHaveBeenCalledTimes(1);
    expect(selected).toHaveBeenCalledWith(expect.objectContaining({ source: "model-first-step", kind: "choice" }));
  });

  it.each([
    ["end", end],
    ["play:knight", knight],
  ])("plays a queued %s when only ending or revealing moves remain", async (queued, expected) => {
    const state = position(["Wood", "Brick"]);
    state.G.core.playerStateById["0"].devCards = ["knight"];
    const { choices } = buildLlmDecision(state, "0");
    const road = choices.find(({ move }) => move === "placeRoad");
    const { request, choose, selected } = chooseWith([{ actions: [`road:${road.args[0]}`, queued] }]);

    await expect(choose(state)).resolves.toEqual([{ move: road.move, args: road.args }]);
    const built = play(state, "0", road);
    expect(buildLlmDecision(built, "0").choices.map(({ move, args }) => ({ move, args }))).toEqual([knight, end]);
    await expect(choose(built)).resolves.toEqual([expected]);
    expect(request).toHaveBeenCalledTimes(1);
    expect(selected).toHaveBeenLastCalledWith(expect.objectContaining({ source: "plan-continuation", kind: "turn" }));
  });

  it("handles an affordable development card as a single choice when no build or trade is legal", async () => {
    const state = position(["Sheep", "Wheat", "Ore"]);
    const { request, choose } = chooseWith([{ choiceID: "A1" }]);
    await expect(choose(state)).resolves.toEqual([{ move: "buyDevCard", args: [] }]);
    expect(request.mock.calls[0][1].choices.map(({ id }) => id)).toEqual(["A1", "A2"]);
    expect(request.mock.calls[0][1]).not.toHaveProperty("turnPlan");
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("trades into an otherwise unaffordable city and ends using one deduplicated request", async () => {
    let state = position(cityTradeHand);
    const city = upgrade(state);
    const cityId = `city:${city.args[0]}`;
    const { request, choose, selected } = chooseWith([
      { actions: ["trade:Wood:Ore", cityId, "end"] }
    ]);
    const originStateID = state._stateID;

    for (const move of [trade, city, end]) {
      const [first, duplicate] = await Promise.all([choose(state), choose(state)]);
      expect(first).toEqual([move]);
      expect(duplicate).toEqual(first);
      state = play(state, "0", move);
    }

    expect(request).toHaveBeenCalledTimes(1);
    expect(selected.mock.calls.map(([record]) => [record.source, record.kind, record.originStateID]))
      .toEqual([
        ["model-first-step", "turn", originStateID],
        ["plan-continuation", "turn", originStateID],
        ["plan-continuation", "turn", originStateID],
      ]);
    const [, input] = request.mock.calls[0];
    expect(input).toMatchObject({ turnPlan: { maxSteps: 6 }, position: { stage: "postRoll" } });
    expect(input.choices).toContainEqual({ id: "trade:Wood:Ore", label: expect.any(String) });
    expect(input.choices.map(({ id }) => id)).not.toContain(cityId);
    expect(state.G.core.buildingsByNodeId[city.args[0]]).toEqual({ ownerId: "0", type: "city" });
    expect(state.ctx.currentPlayer).toBe("1");
  });

  it.each([["My city is next.", 1], ["Unrelated speech", 2]])(
    "continues only past its own accepted remark (%s)", async (text, calls) => {
      const state = position(cityTradeHand);
      const city = upgrade(state);
      const { request, choose } = chooseWith([
        { actions: ["trade:Wood:Ore", `city:${city.args[0]}`], tableTalk: "My city is next." },
        { actions: ["end"] }
      ]);
      const [move] = await choose(state);
      expect(move.tableTalk).toBe("My city is next.");
      const traded = structuredClone(play(state, "0", trade));
      traded.G.gameLog.push({ id: ++traded.G.gameLogSeq, phase: "main", turn: traded.ctx.turn,
        type: "table:talk", actorId: "0", data: { text } });
      await expect(choose(traded)).resolves.toEqual([calls === 1 ? city : end]);
      expect(request).toHaveBeenCalledTimes(calls);
    }
  );

  it("advertises an unaffordable city as a post-trade target at 14 VP", async () => {
    const initial = position(cityTradeHand);
    const { core, coreTopology } = initial.G;
    const player = core.playerStateById["0"];
    for (let i = 0; i < 3; i++) {
      const site = buildableNodes(core, coreTopology, "0", { initialPlacement: true })
        .find(id => !coreTopology.portsByNodeId[id]);
      core.buildingsByNodeId[site] = { ownerId: "0", type: "city" };
      player.citiesRemaining--;
    }
    for (let i = 0; i < 4; i++) {
      const index = core.devDeck.indexOf("victoryPoint");
      expect(index).toBeGreaterThanOrEqual(0);
      player.devCards.push(...core.devDeck.splice(index, 1));
    }
    player.knightsPlayed = core.ruleset.largestArmyMinKnights;
    recomputeLargestArmy(core);

    const { request, choose } = chooseWith([]);
    request.mockImplementationOnce(async (_config, input) => {
      const [target] = input.turnPlan.targetsBeforePayment?.city ?? [];
      return { actions: ["trade:Wood:Ore", `city:${target}`, "end"] };
    });

    expect(await choose(initial)).toEqual([trade]);
    const [, input] = request.mock.calls[0];
    expect(input.position.self.victoryPoints).toBe(14);
    expect(input.board.rules.victoryPointsToWin).toBe(15);
    expect(input.choices.some(({ id }) => id.startsWith("city:"))).toBe(false);
    expect(input.turnPlan.maritimeRates.Wood).toBe(4);
    const ownSettlements = input.position.buildings
      .filter(piece => piece.ownerId === "0" && piece.type === "settlement")
      .map(piece => piece.nodeId);
    expect(input.turnPlan.targetsBeforePayment.city).toEqual(ownSettlements);
    const traded = play(initial, "0", trade);
    const [city] = await choose(traded);
    expect(city.move).toBe("placeCity");
    const won = play(traded, "0", city);
    expect(won.ctx.gameover).toMatchObject({ winnerId: "0", reason: "victoryPoints" });
    expect(await choose(won, "0")).toEqual([]);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("keeps the applied prefix and requests a fresh decision for an illegal tail", async () => {
    const initial = position(cityTradeHand);
    const ownCity = upgrade(initial);
    const otherCity = upgrade(initial, "1");
    const { request, choose, selected } = chooseWith([
      { actions: ["trade:Wood:Ore", `city:${otherCity.args[0]}`, "end"] },
      { actions: [`city:${ownCity.args[0]}`] }
    ]);

    expect(await choose(initial)).toEqual([trade]);
    const afterTrade = play(initial, "0", trade);
    expect(await choose(afterTrade)).toEqual([ownCity]);
    expect(request).toHaveBeenCalledTimes(2);
    expect(selected.mock.calls.map(([record]) => [record.source, record.kind, record.originStateID]))
      .toEqual([
        ["model-first-step", "turn", initial._stateID],
        ["model-first-step", "turn", afterTrade._stateID],
      ]);
    const [, secondInput] = request.mock.calls[1];
    expect(secondInput.position.self.resources).toEqual({ Wheat: 2, Ore: 3 });
    expect(secondInput.choices).toContainEqual({ id: `city:${ownCity.args[0]}`, label: expect.any(String) });
    expect(secondInput.turnPlan.targetsBeforePayment).not.toHaveProperty("city");
    expect(play(afterTrade, "0", ownCity).G.core.buildingsByNodeId[ownCity.args[0]].type).toBe("city");
  });

  it("requests a fresh decision after the development card draw", async () => {
    const initial = position(["Wood", "Brick", "Sheep", "Wheat", "Ore"]);
    const drawn = initial.G.core.devDeck[0];
    const { request, choose } = chooseWith([
      { actions: ["buyDev", "end"] }, { actions: ["end"] }
    ]);

    const buy = { move: "buyDevCard", args: [] };
    expect(await choose(initial)).toEqual([buy]);
    const afterBuy = play(initial, "0", buy);
    expect(afterBuy.G.core.playerStateById["0"].devCards).toEqual([drawn]);
    expect(await choose(afterBuy)).toEqual([end]);
    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls[1][1].position.self.devCards).toEqual({ [drawn]: 1 });
  });

  it("requests a robber decision after starting a knight", async () => {
    const initial = position(cityTradeHand);
    initial.G.core.playerStateById["0"].devCards = ["knight"];
    initial.G.core.ruleset.friendlyRobber.enabled = false;
    const { request, choose } = chooseWith([{ actions: ["play:knight", "end"] }]);
    const knight = { move: "playDevCardStart", args: ["knight"] };

    expect(await choose(initial)).toEqual([knight]);
    const robber = play(initial, "0", knight);
    request.mockImplementationOnce(async (_, input) => ({
      choiceID: input.choices[0].id
    }));
    const [move] = await choose(robber);
    expect(move.move).toBe("moveRobber");
    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls[1][1]).toMatchObject({ position: { stage: "moveRobber" } });
    expect(play(robber, "0", move).ctx.activePlayers["0"]).toBe("postRoll");
  });

  it("discards the old plan when the turn ends", async () => {
    const initial = position(["Wood", "Brick"]);
    const road = buildLlmDecision(initial, "0").choices.find(({ move }) => move === "placeRoad");
    const { request, choose } = chooseWith([
      { actions: ["end", `road:${road.args[0]}`] }, { actions: ["end"] }
    ]);

    expect(await choose(initial)).toEqual([end]);
    const opponentTurn = play(initial, "0", end);
    expect(await choose(opponentTurn, "0")).toEqual([]);
    const nextTurn = play(rollToPostRoll(opponentTurn), "1", end);
    const myPostRoll = rollToPostRoll(nextTurn);
    expect(await choose(myPostRoll)).toEqual([end]);
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("discards a plan when a different action advanced the expected revision", async () => {
    const initial = position(["Wood", "Wood", "Wood", "Wood", "Wood", "Brick"]);
    const road = buildLlmDecision(initial, "0").choices.find(({ move }) => move === "placeRoad");
    const { request, choose } = chooseWith([
      { actions: ["trade:Wood:Ore", `road:${road.args[0]}`, "end"] },
      { actions: ["end"] }
    ]);

    expect(await choose(initial)).toEqual([trade]);
    const alternate = {
      move: "maritimeTrade",
      args: [{ give: trade.args[0].give, receive: ["Brick"] }]
    };
    const advanced = play(initial, "0", alternate);
    expect(buildLlmDecision(advanced, "0").choices).toContainEqual(road);
    expect(await choose(advanced)).toEqual([end]);
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("requests a fresh decision when a road changes the award holder", async () => {
    const initial = position(["Wood", "Wood", "Brick", "Brick"]);
    initial.G.core.ruleset.longestRoadMinLength = 2;
    const roads = buildLlmDecision(initial, "0").choices.filter(({ move }) => move === "placeRoad");
    const awardingRoad = roads.find((road) =>
      play(initial, "0", road).G.core.awards.longestRoadOwnerId === "0"
    );
    const { request, choose } = chooseWith([
      { actions: [`road:${awardingRoad.args[0]}`, "end"] }, { actions: ["end"] }
    ]);

    expect(await choose(initial)).toEqual([{ move: awardingRoad.move, args: awardingRoad.args }]);
    const awarded = play(initial, "0", awardingRoad);
    expect(awarded.ctx.activePlayers["0"]).toBe("postRoll");
    expect(awarded.G.gameLog.at(-1)).toMatchObject({ type: "award:longestRoad", actorId: "0" });
    expect(await choose(awarded)).toEqual([end]);
    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls[1][1].position.awards.longestRoadOwnerId).toBe("0");
  });

  it("requests a fresh decision when a settlement leaves Longest Road unclaimed", async () => {
    const initial = position(["Wood", "Wood", "Brick", "Brick", "Sheep", "Wheat"]);
    const { core, coreTopology } = initial.G;
    // The opponent's road continues from settlement 6 through 7–18–19–29–30.
    // Our road approaches intersection 19 from 1 through 14.
    for (const [id, extensions] of [
      ["0", ["1,14", "14,19"]],
      ["1", ["7,18", "18,19", "19,29", "29,30"]]
    ]) {
      for (const edge of extensions) core.roadsByEdgeId[edge] = id;
      core.playerStateById[id].roadsRemaining -= extensions.length;
    }
    recomputeLongestRoad(core, coreTopology);
    expect(core.awards.longestRoadOwnerId).toBe("1");
    const { request, choose } = chooseWith([
      { actions: ["settlement:19", "end"] }, { actions: ["end"] }
    ]);
    const settle = { move: "placeSettlement", args: [19] };
    expect(await choose(initial)).toEqual([settle]);
    const cut = play(initial, "0", settle);
    expect(cut.G.core.awards.longestRoadOwnerId).toBeNull();
    expect(cut.G.gameLog.slice(initial.G.gameLog.length).map(({ type }) => type)).toEqual(["build:settlement"]);
    expect(await choose(cut)).toEqual([end]);
    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls[1][1].position.awards.longestRoadOwnerId).toBeNull();
  });

  it("stops the queued tail after a winning city", async () => {
    const initial = position(["Wheat", "Wheat", "Ore", "Ore", "Ore"]);
    initial.G.core.ruleset.victoryPointsToWin = 3;
    const city = upgrade(initial);
    const { request, choose } = chooseWith([
      { actions: [`city:${city.args[0]}`, "end"] }
    ]);

    expect(await choose(initial)).toEqual([city]);
    const won = play(initial, "0", city);
    expect(won.ctx.gameover).toMatchObject({ winnerId: "0", reason: "victoryPoints" });
    expect(await choose(won, "0")).toEqual([]);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("drops the tail when the expected road was applied by a forced move", async () => {
    const initial = position(["Wood", "Wood", "Brick", "Brick"]);
    const road = buildLlmDecision(initial, "0").choices.find(({ move }) => move === "placeRoad");
    const { request, choose } = chooseWith([
      { actions: [`road:${road.args[0]}`, "end"] }, { actions: ["end"] }
    ]);

    expect(await choose(initial)).toEqual([{ move: road.move, args: road.args }]);
    const forced = play(initial, "0", { ...road, args: [...road.args, { forced: true }] });
    expect(forced.ctx.activePlayers["0"]).toBe("postRoll");
    expect(forced.G.gameLog.at(-1)).toMatchObject({ type: "build:road", forced: true });
    expect(await choose(forced)).toEqual([end]);
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("accepts a voluntary one-step plan and asks again at the next position", async () => {
    const initial = position(cityTradeHand);
    const city = upgrade(initial);
    const { request, choose } = chooseWith([
      { actions: ["trade:Wood:Ore"] }, { actions: [`city:${city.args[0]}`] }
    ]);

    expect(await choose(initial)).toEqual([trade]);
    const advanced = play(initial, "0", trade);
    expect(await choose(advanced)).toEqual([city]);
    expect(request).toHaveBeenCalledTimes(2);
  });
});
