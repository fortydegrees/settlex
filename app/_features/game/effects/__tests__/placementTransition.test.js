import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CreateGameReducer, InitializeGame, getFilterPlayerView } from "boardgame.io/dist/cjs/internal.js";
import { createCatanGame } from "../../../../../lib/game-runtime/Game";
import { createPlacementTransition } from "../placementTransition";

function piece(boardPiece, left) {
  const cancel = vi.fn();
  return {
    dataset: { boardPiece },
    getBoundingClientRect: () => ({ left, top: 0, width: 20, height: 20 }),
    animate: vi.fn(() => ({ cancel, finished: new Promise(() => {}) })),
    cancel,
  };
}

describe("last road to first roll", () => {
  const road = { pieceType: "road", id: "6,7", initialPlacement: true };
  const main = { ctx: { phase: "main" } };
  let motion, pieces, emitCue, transition;
  beforeEach(() => {
    vi.stubGlobal("document", new EventTarget());
    motion = new EventTarget();
    vi.stubGlobal("window", { matchMedia: () => motion });
    pieces = [piece("node:7", 10), piece("node:23", 140), piece("road:20,23", 125), piece("road:6,7", 35)];
    emitCue = vi.fn();
    transition = createPlacementTransition({ boardRef: { current: { querySelectorAll: () => pieces } }, emitCue });
  });
  afterEach(() => {
    transition.reset();
    vi.unstubAllGlobals();
  });

  it("waits for the static road, then lifts both players' pairs starting at the last road", () => {
    const commit = transition.onPlace(road, main);
    expect(emitCue).not.toHaveBeenCalled();
    commit();
    expect(transition.onPlace(road, main)).toBeUndefined();
    expect(emitCue.mock.calls).toEqual([["placement:complete"]]);
    const delays = pieces.map(p => p.animate.mock.calls[0][1].delay);
    expect(delays[0]).toBe(delays[3]);
    expect(delays[1]).toBe(delays[2]);
    expect(delays[1]).toBeGreaterThan(delays[0]);
    transition.cancel();
    expect(pieces.every(p => p.cancel.mock.calls.length === 1)).toBe(true);
  });

  it("ignores other builds, finished games, hidden tabs and late placement after a roll", () => {
    expect(transition.onPlace({ ...road, initialPlacement: false }, main)).toBeUndefined();
    expect(transition.onPlace({ ...road, pieceType: "settlement" }, main)).toBeUndefined();
    expect(transition.onPlace(road, { ctx: { phase: "placement" } })).toBeUndefined();
    expect(transition.onPlace(road, { ctx: { phase: "main", gameover: {} } })).toBeUndefined();
    expect(transition.onPlace(road, { ...main, G: { core: { turn: { hasRolled: true } } } })).toBeUndefined();
    document.hidden = true;
    expect(transition.onPlace(road, main)).toBeUndefined();
    expect(emitCue).not.toHaveBeenCalled();
  });

  it("keeps the cue with reduced motion and ends an active wave if the preference changes", () => {
    motion.matches = true;
    transition.onPlace(road, main)();
    expect(emitCue.mock.calls).toEqual([["placement:complete"]]);
    expect(pieces.some(p => p.animate.mock.calls.length)).toBe(false);
    transition.reset();
    motion.matches = false;
    transition.onPlace(road, main)();
    motion.dispatchEvent(new Event("change"));
    expect(pieces.every(p => p.cancel.mock.calls.length === 1)).toBe(true);
  });

  it.each(["roll", "hidden", "unmount"])("drops a pending transition on %s", reason => {
    const commit = transition.onPlace(road, main);
    if (reason === "roll") transition.cancel();
    if (reason === "hidden") document.dispatchEvent(new Event("visibilitychange"));
    if (reason === "unmount") transition.reset();
    commit();
    expect(emitCue).not.toHaveBeenCalled();
    expect(pieces.some(p => p.animate.mock.calls.length)).toBe(false);
  });

  it.each([2, 3, 4])("plays once for every seat and spectator in a %i-player opening", numPlayers => {
    const game = createCatanGame({ includeDebugMoves: false });
    const reduce = CreateGameReducer({ game, isClient: false });
    const filter = getFilterPlayerView(game);
    let state = InitializeGame({ game, numPlayers });
    const players = state.ctx.playOrder;
    const viewers = [...players, null].map(playerID => ({
      playerID, effect: createPlacementTransition({ emitCue }),
    }));
    motion.matches = true;
    const move = (type, args = [], playerID = state.ctx.currentPlayer) => {
      state = reduce(state, { type: "MAKE_MOVE", payload: { type, args, playerID } });
      for (const viewer of viewers) {
        const frame = filter(viewer.playerID, { type: "update", args: ["game", state] }).args[1];
        for (const event of frame.plugins.effects.data.queue) {
          if (event.type === "placePiece") viewer.effect.onPlace(event.payload, frame)?.();
        }
      }
    };
    for (const id of players) move("readyUp", [], id);
    for (let turn = 0; turn < 2 * numPlayers; turn++) {
      move("placeSettlement", [state.G.valids.nodes[0]]);
      expect(emitCue).not.toHaveBeenCalled();
      if (numPlayers === 3) move("autoPlaceRoad");
      else move("placeRoad", [state.G.valids.edges[0]]);
    }
    expect(state.ctx.phase).toBe("main");
    expect(emitCue).toHaveBeenCalledTimes(viewers.length);
    viewers.forEach(viewer => viewer.effect.reset());
  });
});
