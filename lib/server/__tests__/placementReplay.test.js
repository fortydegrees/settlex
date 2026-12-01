import { describe, expect, it } from "vitest";
import { InitializeGame, CreateGameReducer } from "boardgame.io/dist/cjs/internal.js";
import { createCatanGame } from "../../game-runtime/Game.js";
import { buildReplayFrames } from "../replays/buildReplayFrames.js";
import fixture from "./fixtures/placementReplay.json";

// JSON archives normalize signed zero in topology coordinates. Compare that persisted representation.
const asArchived = (value) => JSON.parse(JSON.stringify(value));
const expectedG = { ...fixture.initialState.G, ...fixture.expected.G };
const liveShape = (archived) => {
  const current = structuredClone(archived);
  current.runtimeVersion = 1;
  delete current.core.caches;
  delete current.robberTileId;
  delete current.valids.tiles;
  return current;
};

describe("captured seeded placement game", () => {
  it("preserves initial state, legal move results, queues and phase transition", () => {
    const game = {
      ...createCatanGame({ includeDebugMoves: false, includeEffects: true, includeServerMoves: true }),
      seed: fixture.provenance.seed
    };
    const reducer = CreateGameReducer({ game, isClient: false });
    let state = InitializeGame({ game, numPlayers: 2 });
    expect(asArchived(state.G)).toEqual(liveShape(fixture.initialState.G));
    expect(state.ctx).toEqual(fixture.initialState.ctx);
    const placements = [];
    for (const entry of fixture.log.filter(entry => entry.action.type === "MAKE_MOVE")) {
      const previousID = state._stateID;
      state = reducer(state, entry.action);
      expect(state.transients?.error).toBeUndefined();
      expect(state._stateID).toBe(previousID + 1);
      const event = state.plugins.effects.data.queue.find(event => event.type === "placePiece");
      if (event) placements.push(event);
    }
    expect(placements).toEqual(fixture.expected.placements);
    expect(asArchived(state.G)).toEqual(liveShape(expectedG));
    expect(state.ctx).toEqual(fixture.expected.ctx);
    expect(state._stateID).toBe(fixture.expected.stateID);
    expect(state.ctx.phase).toBe("main");
  });

  it("replays a recorded pre-roll no-op under the original game's move semantics", () => {
    const last = buildReplayFrames({ initialState: fixture.initialState, log: fixture.log }).at(-1).state;
    const action = { type: "MAKE_MOVE", payload: { type: "placeRoadFromDevCard", args: [], playerID: last.ctx.currentPlayer } };
    const log = [{ _stateID: last._stateID, action }];
    // Cache presence is optional in either format (for example in a saved scenario).
    delete last.G.core.caches;
    const frames = buildReplayFrames({ initialState: last, log, readOnly: true });
    expect(frames.at(-1).state._stateID).toBe(last._stateID + 1);
    expect(frames.at(-1).state.G.core.roadsByEdgeId).toEqual(last.G.core.roadsByEdgeId);
    const modern = liveShape(last.G);
    modern.core.caches = { buildableNodeIdsByPlayer: {}, buildableEdgeIdsByPlayer: {} };
    expect(() => buildReplayFrames({ initialState: { ...last, G: modern }, log })).toThrow(/failed|did not advance/i);
  });

  it("retains unchanged board geometry across the immutable frames used for notation", () => {
    const frames = buildReplayFrames({ initialState: fixture.initialState, log: fixture.log, readOnly: true });
    expect(frames).toHaveLength(11);
    expect(frames[1].state.G.coreTopology).toBe(frames[0].state.G.coreTopology);
    expect(frames.at(-1).state.G).toEqual(expectedG);
  });

  it("reconstructs the pre-extraction archive through the production replay reducer", () => {
    const archive = structuredClone(fixture);
    const frames = buildReplayFrames({
      initialState: archive.initialState,
      log: archive.log,
      finalState: { G: expectedG, ctx: archive.expected.ctx, _stateID: archive.expected.stateID }
    });
    expect(frames).toHaveLength(11);
    expect(frames.at(-1).state.G).toEqual(expectedG);
    expect(frames.at(-1).state.ctx).toEqual(fixture.expected.ctx);
    // Archive input and every prior frame stay independent of reconstruction.
    frames.at(-1).state.G.core.players.push("unexpected");
    expect(frames[0].state.G).toEqual(fixture.initialState.G);
    expect(archive).toEqual(fixture);
  });
});
