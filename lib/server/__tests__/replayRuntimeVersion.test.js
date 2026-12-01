import { describe, expect, it } from "vitest";
import { CreateGameReducer, InitializeGame } from "boardgame.io/dist/cjs/internal.js";
import { buildTopology, TileTypes } from "@settlehex/game-core";
import { createCatanGame } from "../../game-runtime/Game.js";
import { buildReplayFrames } from "../replays/buildReplayFrames.js";
import placement from "./fixtures/placementReplay.json";

const game = {
  ...createCatanGame({ includeDebugMoves: false, includeEffects: false, includeServerMoves: true }),
  seed: "recorded-runtime"
};
const live = CreateGameReducer({ game, isClient: false });
const action = (type, playerID, args = []) => ({ type: "MAKE_MOVE", payload: { type, playerID, args } });
const replay = (state, actions) => buildReplayFrames({
  initialState: state,
  log: actions.map((move, i) => ({ _stateID: state._stateID + i, action: move }))
}).map((frame) => frame.state);

function mainState(numPlayers, stage) {
  const state = structuredClone(InitializeGame({ game, numPlayers }));
  state.ctx.phase = "main";
  state.ctx.activePlayers = Object.fromEntries(state.G.core.players.map(id => [id, id === "0" ? stage : null]));
  state.G.core.phase = "normal";
  state.G.core.turn.hasRolled = stage !== "preRoll";
  state.G.core.turn.phase = stage === "moveRobber" ? "robberMove" : stage;
  return state;
}

describe("recorded match runtime versions", () => {
  it("marks new games and reports unsupported archive versions", () => {
    const state = mainState(2, "preRoll");
    expect(state.G.runtimeVersion).toBe(1);
    state.G.runtimeVersion = 99;
    expect(() => replay(state, [])).toThrow(/unsupported.*runtime version/i);
  });

  it("preserves the failed historical robber draw before its recorded retry", () => {
    const state = mainState(4, "moveRobber");
    state.plugins.random.data = { seed: "replay" };
    const { core } = state.G;
    core.ruleset.friendlyRobber.enabled = false;
    core.robberTileId = 99;
    state.G.tiles = [{ type: TileTypes.LAND, coordinate: [0, 0, 0],
      tile: { id: 1, resource: "Wood", nodes: { NORTH: 10, SOUTHEAST: 11, SOUTHWEST: 12 } } }];
    state.G.coreTopology = buildTopology(state.G.tiles);
    ["1", "2", "3"].forEach((id, i) => { core.buildingsByNodeId[10 + i] = { ownerId: id, type: "settlement" }; });
    core.playerStateById["1"].resources = ["Wood"];
    core.playerStateById["2"].resources = ["Brick"];
    const timeout = action("autoMoveRobber", "0");
    const old = structuredClone(state);
    delete old.G.runtimeVersion;
    const [, failed, retried] = replay(old, [timeout, timeout]);
    expect(failed.G.core.robberTileId).toBe(99);
    expect(failed.G.core.turn.phase).toBe("robberMove");
    expect(failed.G.gameLog.map(row => row.type)).toEqual(["forced:moveRobber"]);
    expect(retried.G.core.playerStateById["0"].resources).toEqual(["Brick"]);
    expect(retried.G.core.robberTileId).toBe(1);
    expect(retried.G.core.turn.phase).toBe("postRoll");
    expect(live(old, timeout).G).toEqual(failed.G);
    const modern = replay(state, [timeout])[1];
    expect(modern.G.core.turn.phase).toBe("postRoll");
    expect(live(state, timeout).G).toEqual(modern.G);
  });

  it("lets an unversioned match replay the recorded roll after an off-turn victory threshold", () => {
    const state = mainState(3, "postRoll");
    for (const node of [0, 3, 6, 9]) state.G.core.buildingsByNodeId[node] = { ownerId: "1", type: "city" };
    state.G.core.awards.longestRoadOwnerId = "1";
    const end = action("endTurn", "0");
    const old = structuredClone(state);
    delete old.G.runtimeVersion;
    const [, next, rolled] = replay(old, [end, action("rollDice", "1")]);
    expect(next.ctx.gameover).toBeUndefined();
    expect(rolled.G.gameLog.some(row => row.type === "roll" && row.actorId === "1")).toBe(true);
    expect(live(old, end).ctx.gameover).toBeUndefined();
    const after = replay(state, [end])[1];
    expect(after.ctx.gameover).toEqual({ winnerId: "1", reason: "victoryPoints" });
    expect(live(state, end).ctx.gameover).toEqual(after.ctx.gameover);
  });

  it("preserves the recorded setup-road timeout and the new anchored fallback", () => {
    const old = structuredClone(buildReplayFrames({ initialState: placement.initialState,
      log: placement.log.filter(entry => entry._stateID < 3) }).at(-1).state);
    old.G.valids.edges = [];
    const timeout = action("autoPlaceRoad", "0");
    const [, stalled, placed] = replay(old, [timeout, action("placeRoad", "0", ["0,5"])]);
    expect(stalled.G.core.roadsByEdgeId).toEqual({});
    expect(placed.G.core.roadsByEdgeId).toEqual({ "0,5": "0" });
    expect(live(old, timeout).G.core.roadsByEdgeId).toEqual({});
    const modern = structuredClone(old);
    modern.G.runtimeVersion = 1;
    const after = replay(modern, [timeout])[1];
    expect(Object.keys(after.G.core.roadsByEdgeId)).toHaveLength(1);
    expect(live(modern, timeout).G.core.roadsByEdgeId).toEqual(after.G.core.roadsByEdgeId);
  });

  it("restores the active seats after each discard under the match's original rules", () => {
    const modern = mainState(3, "preRoll");
    modern.plugins.random.data = { seed: "roll4" }; // 2 + 5
    modern.G.core.playerStateById["1"].resources = Array(8).fill("Wood");
    modern.G.core.playerStateById["2"].resources = Array(8).fill("Brick");
    const moves = [action("rollDice", "0"), action("discardResources", "1", [Array(4).fill("Wood")])];
    const old = structuredClone(modern);
    delete old.G.runtimeVersion;
    const [, oldRoll, oldDiscard] = replay(old, moves);
    expect(oldRoll.ctx.activePlayers).toEqual({ "1": "robberDiscard", "2": "robberDiscard" });
    expect(oldDiscard.ctx.activePlayers).toEqual({ "2": "robberDiscard" });
    const [, newRoll, newDiscard] = replay(modern, moves);
    expect(newRoll.ctx.activePlayers).toEqual({ "0": null, "1": "robberDiscard", "2": "robberDiscard" });
    expect(newDiscard.ctx.activePlayers).toEqual({ "0": null, "1": null, "2": "robberDiscard" });
  });

  it("reconstructs undo and redo when those operations were recorded in historical controller history", () => {
    const moves = [action("readyUp", "0"), { type: "UNDO", payload: { playerID: "0" } },
      { type: "REDO", payload: { playerID: "0" } }];
    const old = structuredClone(placement.initialState);
    const [, ready, undone, redone] = replay(old, moves);
    expect(ready.G.preGame.readyByPlayerId).toEqual({ "0": true });
    expect(undone.G.preGame.readyByPlayerId).toEqual({});
    expect(redone.G.preGame.readyByPlayerId).toEqual({ "0": true });
    const modern = InitializeGame({ game, numPlayers: 2 });
    expect(() => replay(modern, moves)).toThrow(/failed|did not advance/i);
  });

  it("retains the old inferred resigning seat only during historical reconstruction", () => {
    const modern = mainState(2, "postRoll");
    const old = structuredClone(modern);
    delete old.G.runtimeVersion;
    const resign = action("resign", undefined);
    expect(replay(old, [resign])[1].ctx.gameover).toEqual({ winnerId: "1", reason: "Resignation" });
    expect(() => replay(modern, [resign])).toThrow(/failed|did not advance/i);
    expect(live(old, resign)._stateID).toBe(old._stateID);
  });
});
