import { describe, expect, it } from "vitest";
import { buildSandboxActivePlayers } from "../activePlayers";
import { buildRobberMoveReplayPayload } from "../effectPayloads";
import { TileTypes } from "../../../theme/gameAssets";

describe("buildSandboxActivePlayers", () => {
  it("aligns post-roll sandbox scenarios with the postRoll stage", () => {
    expect(
      buildSandboxActivePlayers({
        core: {
          players: ["0", "1", "2", "3"],
          phase: "normal",
          turn: {
            currentPlayerId: "0",
            phase: "postRoll"
          }
        }
      })
    ).toEqual({
      0: "postRoll",
      1: null,
      2: null,
      3: null
    });
  });

  it.each([
    ["monopoly", "devCardChoice", undefined],
    ["yearOfPlenty", "devCardChoice", undefined],
    ["roadBuilding", "roadBuilding", 1],
  ])("keeps a pending %s play in its resolving stage", (type, stage, pendingRoads) => {
    expect(buildSandboxActivePlayers({
      core: { players: ["0", "1"], phase: "normal", turn: { currentPlayerId: "0", phase: "postRoll" } },
      devCardPlay: { type, playerId: "0", pendingRoads },
    })).toEqual({ 0: stage, 1: null });
  });

  it("keeps robber discard scenarios on the pending discarder seats", () => {
    expect(
      buildSandboxActivePlayers({
        core: {
          players: ["0", "1", "2", "3"],
          phase: "normal",
          turn: {
            currentPlayerId: "0",
            phase: "robberDiscard",
            pendingDiscards: ["1", "3"]
          }
        }
      })
    ).toEqual({
      0: null,
      1: "robberDiscard",
      2: null,
      3: "robberDiscard"
    });
  });

  it("hands opening placement to the seat selected by the snake order", () => {
    const G = { core: { players: ["0", "1"], phase: "placement", turn: { currentPlayerId: "0" } } };
    expect(buildSandboxActivePlayers(G, { currentPlayer: "1" })).toEqual({ 0: null, 1: "settlement" });
  });

  it("keeps road-placement sandbox scenarios on the road stage", () => {
    expect(
      buildSandboxActivePlayers({
        core: {
          players: ["0", "1", "2", "3"],
          phase: "placement",
          turn: {
            currentPlayerId: "0"
          },
          pendingRoadFromNodeIdByPlayer: {
            0: "1,2,3"
          }
        },
        valids: {
          edges: []
        }
      })
    ).toEqual({
      0: "road",
      1: null,
      2: null,
      3: null
    });
  });
});

describe("sandbox robber replay targets", () => {
  // Tile 1 holds the robber. Tile 2 touches the viewer's settlement (node 20);
  // tile 3 touches only the opponent's (node 30).
  const G = {
    core: {
      robberTileId: 1,
      buildingsByNodeId: {
        20: { ownerId: "0", type: "settlement" },
        30: { ownerId: "1", type: "settlement" }
      }
    },
    tiles: [
      { type: TileTypes.LAND, coordinate: [0, 0, 0], tile: { id: 1, nodes: { N: 10 } } },
      { type: TileTypes.LAND, coordinate: [1, -1, 0], tile: { id: 2, nodes: { N: 20 } } },
      { type: TileTypes.LAND, coordinate: [2, -2, 0], tile: { id: 3, nodes: { N: 30 } } }
    ]
  };

  it("lands the opponent's robber on the viewer's buildings on request", () => {
    expect(
      buildRobberMoveReplayPayload({ G, actorId: "1", viewerId: "0", target: "viewer" })
    ).toEqual({ actorId: "1", fromTileId: 1, toTileId: 2 });
  });

  it("lands it clear of the viewer's buildings on request", () => {
    expect(
      buildRobberMoveReplayPayload({ G, actorId: "1", viewerId: "0", target: "away" })
    ).toEqual({ actorId: "1", fromTileId: 1, toTileId: 3 });
  });
});
