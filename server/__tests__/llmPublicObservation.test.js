import { describe, expect, it } from "vitest";
import { CreateGameReducer, InitializeGame } from "boardgame.io/dist/cjs/internal.js";
import { createCatanGame } from "../../lib/game-runtime/Game.js";
import { maskPlayerView } from "../../lib/game-runtime/setup/playerView.js";
import { formatLogEntry } from "../../lib/shared/gameText.js";
import { buildLlmEventWindow } from "../bots/llm/decisionObservation.js";
import { buildLlmDecision } from "../bots/llm/decision.js";

const game = {
  ...createCatanGame({ includeDebugMoves: false, includeEffects: false }),
  seed: "public-llm-observation-v1"
};
const reduce = CreateGameReducer({ game, isClient: false });

function startPreRoll() {
  const state = structuredClone(InitializeGame({ game, numPlayers: 2 }));
  state.ctx.phase = "main";
  state.ctx.activePlayers = { "0": "preRoll" };
  state.G.core.phase = "normal";
  return state;
}

function play(state, move, args = []) {
  const playerID = state.ctx.currentPlayer;
  const next = reduce(state, { type: "MAKE_MOVE", payload: { type: move, args, playerID } });
  expect(next._stateID).toBe(state._stateID + 1);
  return next;
}

function rollToPostRoll(state) {
  let rolled = play(state, "rollDice");
  const actor = rolled.ctx.currentPlayer;
  if (rolled.ctx.activePlayers[actor] === "moveRobber") {
    const [robber] = buildLlmDecision(rolled, actor).choices;
    rolled = play(rolled, robber.move, robber.args);
  }
  expect(rolled.ctx.activePlayers[actor]).toBe("postRoll");
  return rolled;
}

describe("hosted bot public observation", () => {
  it.each([3, 4])("describes the actual %i-seat opening order and applies bystander visibility", count => {
    let state = InitializeGame({ game, numPlayers: count });
    for (const id of state.G.core.players) {
      state = reduce(state, { type: "MAKE_MOVE", payload: { type: "readyUp", playerID: id, args: [] } });
    }
    const seats = state.G.core.players;
    const { position, board, opening } = buildLlmDecision(state, state.ctx.currentPlayer);
    expect(position).toMatchObject({
      modeId: `standard-${count}p`, rulesetId: "standard",
      turnOrder: [...seats, ...[...seats].reverse()], turnOrderIndex: 0
    });
    expect(board.rules.victoryPointsToWin).toBe(state.G.core.ruleset.victoryPointsToWin);
    expect(position.opponents).toHaveLength(count - 1);
    expect(opening.maxPairs).toBe(1);
    const G = { ...state.G, gameLog: [
      { actorId: "0", type: "robber:steal", turn: 8, data: { victimId: "1", resource: "Ore" } },
      { actorId: "0", type: "dev:buy", turn: 8, data: { cardType: "knight" } }
    ] };
    expect(buildLlmEventWindow({ G }, "2", 0).events.map(row => row.data)).toEqual([{ victimId: "1" }, {}]);
    expect(buildLlmEventWindow({ G }, "1", 0).events[0].data.resource).toBe("Ore");
  });

  it("explains the score visible to the acting player and the starting deck composition", () => {
    const state = startPreRoll();
    const core = state.G.core;
    core.buildingsByNodeId = { 11: { ownerId: "0", type: "city" }, 18: { ownerId: "0", type: "settlement" } };
    core.playerStateById["0"].devCards = ["victoryPoint"];
    core.awards.longestRoadOwnerId = "0";
    core.awards.largestArmyOwnerId = "0";
    const { board: { rules }, position } = buildLlmDecision(state, "0");
    const vp = rules.points;
    expect(vp.settlement + vp.city + vp.victoryPointCard + vp.longestRoad + vp.largestArmy)
      .toBe(position.self.victoryPoints);
    expect(rules.initialDevCardCounts).toEqual(core.ruleset.devCardCounts);
    expect(buildLlmDecision(state, "1").position.opponents[0].victoryPoints)
      .toBe(position.self.victoryPoints - vp.victoryPointCard);
  });
  it("includes the actorless public shortage from an actual resource-producing roll", () => {
    const initial = startPreRoll();
    const firstRoll = play(structuredClone(initial), "rollDice").G.gameLog.find(({ type }) => type === "roll");
    const [tile] = initial.G.tiles.filter(({ type, tile }) =>
      type === "Land" && tile.number === firstRoll.data.total && tile.resource !== "Desert"
    );
    const nodeId = Object.values(tile.tile.nodes)[0];
    const { resource } = tile.tile;
    initial.G.core.buildingsByNodeId[nodeId] = { ownerId: "1", type: "city" };
    initial.G.core.bank.resources = [resource];
    const after = play(initial, "rollDice");
    const visible = maskPlayerView({ G: after.G, ctx: after.ctx, playerID: "0" });
    const shortage = visible.gameLog.find(({ type }) => type === "resource:shortage");
    expect(shortage).toMatchObject({
      type: "resource:shortage",
      data: { resource, required: 2, available: 1, allocatedByPlayerId: { "1": 1 } }
    });
    expect(shortage).not.toHaveProperty("actorId");
    expect(formatLogEntry(shortage).some(({ text }) => text?.includes("Bank only had 1 of 2"))).toBe(true);

    const { events } = buildLlmDecision(after, "0").position;
    expect(events.find(({ type }) => type === "resource:shortage")).toEqual({
      actorId: "system",
      type: "resource:shortage",
      turn: shortage.turn,
      data: { resource, required: 2, available: 1, allocatedByPlayerId: { "1": 1 } }
    });

    const malformed = structuredClone(after);
    malformed.G.gameLog.push(
      { type: "roll", actorId: "system", data: { total: 12 } },
      { type: "resource:gain", data: { resources: { Ore: 25 } } },
      { type: "resource:shortage", data: { resource, required: 2, available: "private" } }
    );
    expect(buildLlmDecision(malformed, "0").position.events).toEqual(events);
  });

  it("shows exact finite bank stock including zeros before and after a real trade", () => {
    const initial = startPreRoll();
    initial.G.core.playerStateById["0"].resources = Array(4).fill("Wood");
    initial.G.core.bank.resources = ["Sheep", "Wheat", "Ore", "Ore"];
    const rolled = rollToPostRoll(initial);
    const after = play(rolled, "maritimeTrade", [{ give: Array(4).fill("Wood"), receive: ["Ore"] }]);
    expect(maskPlayerView({ G: rolled.G, ctx: rolled.ctx, playerID: "0" }).core.bank.resources)
      .toEqual(["Sheep", "Wheat", "Ore", "Ore"]);
    expect(buildLlmDecision(rolled, "0").position.bankResourceCounts)
      .toEqual({ Wood: 0, Brick: 0, Sheep: 1, Wheat: 1, Ore: 2 });
    expect(buildLlmDecision(after, "0").position.bankResourceCounts)
      .toEqual({ Wood: 4, Brick: 0, Sheep: 1, Wheat: 1, Ore: 1 });
    const unlimited = structuredClone(rolled);
    unlimited.G.core.ruleset.bank.finite = false;
    expect(buildLlmDecision(unlimited, "0").position).not.toHaveProperty("bankResourceCounts");
  });

  it("keeps the last 24 public rolls independent of recent non-roll events and the hidden dice state", () => {
    let state = startPreRoll();
    for (let turn = 0; turn < 28; turn++) {
      state = play(rollToPostRoll(state), "endTurn");
    }
    state = structuredClone(state);
    state.G.core.playerStateById["1"].resources = ["Ore"];
    state.G.core.playerStateById["1"].devCards = ["victoryPoint"];
    state.G.gameLog.push(
      { type: "roll", actorId: "system", data: { total: 12 } },
      { type: "resource:gain", data: { resources: { Ore: 25 } } },
      ...Array.from({ length: 24 }, () =>
        ({ type: "turn:end", actorId: "0", data: {} }))
    );
    const masked = maskPlayerView({ G: state.G, ctx: state.ctx, playerID: "0" });
    expect(masked.diceState).toEqual({ mode: "balanced" });
    expect(masked.core.playerStateById["1"].resources).toEqual(["hidden"]);
    const observation = buildLlmDecision(state, "0");
    expect(observation.board.rules.diceMode).toBe(masked.core.ruleset.diceMode);
    expect(observation.board.rules.diceMechanics).toMatch(/36.*13/);
    expect(observation.position.recentRolls).toEqual(masked.gameLog
      .filter(({ type, actorId }) => type === "roll" && (actorId === "0" || actorId === "1"))
      .slice(-24)
      .map(({ actorId, data }) => [actorId, data.total]));
    expect(observation.position.events.every(({ type }) => type === "turn:end")).toBe(true);

    const changed = structuredClone(state);
    changed.G.diceState = { mode: "balanced", deck: ["private dice deck"], cardsLeft: 6, recentTotals: [12] };
    changed.G.core.devDeck.reverse();
    changed.G.core.playerStateById["1"].resources = ["Wheat"];
    changed.G.core.playerStateById["1"].devCards = ["knight"];
    expect(buildLlmDecision(changed, "0")).toEqual(observation);
  });

  it("projects production and distinct dice modes without using a live deck", () => {
    const state = startPreRoll();
    state.G.core.ruleset.diceMode = "random";
    const { rules } = buildLlmDecision(state, "0").board;
    expect(rules).toMatchObject({
      diceMode: "random",
      production: { settlement: 1, city: 2, robberBlocks: true }
    });
    expect(rules.diceMechanics).toMatch(/two.*six-sided/i);
    expect(rules.production.shortage).toMatch(/sole claimant.*multiple claimants/i);
  });
});
