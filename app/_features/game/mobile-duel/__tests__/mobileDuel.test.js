import { describe, expect, it } from "vitest";
import { getPortRenderModel } from "../../board/portLayout";
import { duelDiceRest, duelSideWidth, getDuelLayout, duelHudMode, getDuelInput, getDuelBuild } from "../mobileDuel";

function seat(id = "0", stage = "settlement") {
  return {
    matchID: "two", playerID: id, _stateID: 3, isMultiplayer: true, isConnected: true,
    G: { modeId: "duel", core: { players: ["0", "1"] } },
    ctx: { numPlayers: 2, phase: "placement", turn: 1, currentPlayer: id, activePlayers: { [id]: stage } },
  };
}

describe("mobile duel routing", () => {
  it("keeps both hands in one column beside the island on short landscape screens", () => {
    expect(duelSideWidth({ width: 390, height: 844 })).toBe(0);
    expect(duelSideWidth({ width: 667, height: 375 })).toBe(320);
    expect(duelSideWidth({ width: 844, height: 390 })).toBe(371);
    expect(duelSideWidth({ width: 1024, height: 768 })).toBe(0);
  });

  const phone = { width: 390, height: 699 };
  it.each(["0", "1"])("fits the hand and panels for either seat (%s)", id => {
    const player = seat(id);
    for (const [width, height] of [
      [390, 699], [844, 390], [640, 820], [743, 1133], [912, 684], [943, 768], [959, 420],
    ]) expect(duelHudMode(player, { width, height })).toBe("compact");
    for (const [width, height] of [
      [744, 1133], [768, 1024], [799, 1180], [800, 800], [820, 1180], [960, 1024], [1024, 1366], [1199, 1200],
    ]) expect(duelHudMode(player, { width, height })).toBe("tablet");
    for (const [width, height] of [
      [0, 0], [944, 700], [959, 768], [960, 768], [1023, 768], [1024, 768], [1180, 820],
      [1200, 1300], [1280, 800], [1440, 900], [3840, 2160],
    ]) expect(duelHudMode(player, { width, height })).toBe("desktop");
  });

  it("leaves replay, watchers, unresolved seats and other table sizes alone", () => {
    const player = seat();
    for (const patch of [
      { isReplay: true }, { playerID: null }, { playerID: "" }, { playerID: "2" },
      { ctx: { ...player.ctx, numPlayers: 3 } },
      { G: { core: { players: ["0", "1", "2", "3"] } } },
    ]) {
      expect(duelHudMode({ ...player, ...patch }, phone)).toBeNull();
      expect(duelHudMode({ ...player, ...patch }, { width: 820, height: 1180 })).toBeNull();
    }
  });
});

describe("resting duel dice", () => {
  it("makes the pair larger on tall phones and caps it on tablets", () => {
    const restingWidth = (width, height) => {
      const viewport = { width, height };
      return 140 * duelDiceRest(viewport, getDuelLayout(viewport)).scale;
    };
    expect(restingWidth(320, 568)).toBeGreaterThanOrEqual(63);
    expect(restingWidth(390, 844)).toBeGreaterThan(restingWidth(390, 699));
    expect(restingWidth(430, 932)).toBeGreaterThan(restingWidth(390, 844));
    expect(restingWidth(768, 1024)).toBeLessThanOrEqual(90);
  });

  it.each([[844, 390, true], [820, 390, true], [667, 375, false], [568, 320, false], [480, 320, false]])(
    "rests beside the hand or clears the corner port at %i × %i", (width, height, beside) => {
      const viewport = { width, height };
      const layout = getDuelLayout(viewport);
      const { scale, clearance } = duelDiceRest(viewport, layout);
      const left = width - duelSideWidth(viewport) - 20 - 140 * scale;
      const y = Math.max(height - 120, height / 2 + clearance);
      expect(Math.abs(y - (height - 120)) < 10).toBe(beside);
      for (const coordinate of [[1, -3, 2], [-1, -2, 3]]) {
        const { marker } = getPortRenderModel({
          coordinate, direction: "NORTHWEST", size: layout.size, boardCenter: layout.center,
        });
        if (left < marker.left + marker.width) {
          expect(y - 40 * scale).toBeGreaterThan(marker.top + marker.height);
        }
      }
      expect(y + 40 * scale).toBeLessThan(height);
    }
  );
});

describe("mobile board input", () => {
  it("the command can immediately follow an opening placement while the hand catches up", () => {
    const presented = seat("1");
    const live = { ...seat("1", "road"), _stateID: 4 };
    const input = getDuelInput(presented, live);
    expect(input).toBe(live);
    expect(getDuelBuild(input)).toMatchObject({ move: "placeRoad", paid: false });
    expect(getDuelBuild({ ...live, ctx: { ...live.ctx, activePlayers: { "0": "road" } } })).toBeUndefined();
  });
  it("drops stale selections on disconnect, a newer main turn, game over or replay", () => {
    const current = { ...seat(), ctx: { ...seat().ctx, phase: "main", activePlayers: { "0": "postRoll" } } };
    for (const patch of [
      { isConnected: false }, { _stateID: 4 }, { ctx: { ...current.ctx, gameover: { winner: 1 } } },
    ]) expect(getDuelInput(current, { ...current, ...patch })).toBeNull();
    expect(getDuelInput({ ...current, isReplay: true }, current)).toBeNull();
    expect(getDuelBuild(current, { pieceType: "city" })).toMatchObject({ move: "placeCity", paid: true });
    expect(getDuelBuild(null)).toBeUndefined();
  });
  it.each([["moveRobber", "moveRobber"], ["roadBuilding", "placeRoadFromDevCard"]])(
    "ignores stale paid builds in %s", (stage, move) => {
      const game = seat("0", stage);
      game.ctx.phase = "main";
      expect(getDuelBuild(game, { pieceType: "city" }).move).toBe(move);
    }
  );
});
