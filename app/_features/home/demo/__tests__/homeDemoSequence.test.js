import { describe, expect, it } from "vitest";
import { buildableEdges, buildableNodes, createEmptyState, getLongestRoadLength } from "@settlehex/game-core";
import { HOME_DEMO_BOARD_PRESET } from "../homeDemoPreset";
import {
  HOME_DEMO_PLAYER_COLORS,
  HOME_DEMO_SCENES,
  applyHomeDemoEvent,
  createHomeDemoPieceState,
  getHomeDemoReducedMotionPieceState,
  prepareHomeDemoEventState
} from "../homeDemoSequence";
import { buildRenderMaps } from "../../../game/board/renderMaps";

const topology = HOME_DEMO_BOARD_PRESET.coreTopology;
const players = Object.keys(HOME_DEMO_PLAYER_COLORS);

describe("home demo sequence", () => {
  it("opens each duel on a different board position and uses just two colours", () => {
    expect(players).toHaveLength(2);
    expect(HOME_DEMO_SCENES.length).toBeGreaterThanOrEqual(3);
    const starts = HOME_DEMO_SCENES.map(scene => Object.keys(scene.initialPieces.roadsByEdgeId).sort().join(" "));
    expect(new Set(starts).size).toBe(starts.length);
  });

  it.each(HOME_DEMO_SCENES)("replays legal placements on the displayed island in $id", (scene) => {
    const core = createEmptyState(players);
    core.phase = "normal";
    const starts = {};
    const checkBuilding = (playerId, nodeId, initialPlacement) => {
      expect(players).toContain(playerId);
      expect(buildableNodes(core, topology, playerId, { initialPlacement })).toContain(nodeId);
      core.buildingsByNodeId[nodeId] = { type: "settlement", ownerId: playerId };
      if (initialPlacement) starts[playerId] = nodeId;
    };
    const checkRoad = (playerId, edgeId, initialPlacement) => {
      expect(players).toContain(playerId);
      const fromNodeId = starts[playerId];
      expect(buildableEdges(core, topology, playerId, { initialPlacement, fromNodeId })).toContain(edgeId);
      core.roadsByEdgeId[edgeId] = playerId;
    };
    for (const piece of Object.values(scene.initialPieces.buildingsByNodeId)) {
      checkBuilding(piece.playerId, piece.nodeId, true);
    }
    for (const road of Object.values(scene.initialPieces.roadsByEdgeId)) {
      checkRoad(road.playerId, road.edgeId, true);
    }
    let previousAtMs = 0;
    for (const { type, target, playerId, atMs, setupPhase = false } of scene.events) {
      expect(atMs).toBeGreaterThan(previousAtMs);
      expect(atMs).toBeLessThan(scene.durationMs);
      previousAtMs = atMs;
      if (type === "place-road") checkRoad(playerId, target.edgeId, setupPhase);
      else if (type === "place-settlement") checkBuilding(playerId, target.nodeId, setupPhase);
      else {
        const building = core.buildingsByNodeId[target.nodeId];
        expect(building).toEqual({ type: "settlement", ownerId: playerId });
        building.type = "city";
      }
    }
    for (const player of players) {
      const setup = scene.events.filter(e => e.setupPhase && e.playerId === player);
      expect(setup.map(e => e.type)).toEqual(["place-settlement", "place-road"]);
    }
    expect(scene.durationMs - previousAtMs).toBeGreaterThan(2000);
  });

  it("settles the contested junction in the opening seconds and holds the reply for reduced motion", () => {
    const { initialPieces, events } = HOME_DEMO_SCENES[0];
    const opening = events.filter(event => event.atMs < 9000).reduce(applyHomeDemoEvent, initialPieces);
    expect(opening.roadsByEdgeId["29,32"].playerId).toBe("home-blue");
    expect(opening.roadsByEdgeId["31,32"].playerId).toBe("home-red");
    expect(opening.buildingsByNodeId[32]).toMatchObject({ playerId: "home-blue", type: "settlement" });
    expect(opening.buildingsByNodeId[34]).toMatchObject({ playerId: "home-red", type: "city" });
    expect(getHomeDemoReducedMotionPieceState()).toEqual(opening);
  });

  it("shows a five-road connection being broken by an opponent’s settlement", () => {
    const scene = HOME_DEMO_SCENES.find(scene => scene.id === "cut-the-road");
    const cut = scene.events.findIndex(event => !event.setupPhase && event.type === "place-settlement");
    const before = scene.events.slice(0, cut).reduce(applyHomeDemoEvent, scene.initialPieces);
    const after = applyHomeDemoEvent(before, scene.events[cut]);
    const length = ({ roadsByEdgeId, buildingsByNodeId }) => getLongestRoadLength({
      roadsByEdgeId: Object.fromEntries(Object.values(roadsByEdgeId).map(road => [road.edgeId, road.playerId])),
      buildingsByNodeId: Object.fromEntries(Object.values(buildingsByNodeId).map(b => [b.nodeId, { ownerId: b.playerId }])),
    }, topology, "home-blue");
    expect(length(before)).toBe(5);
    expect(length(after)).toBeLessThan(5);
  });

  it("commits roads, settlements, and city upgrades into demo state", () => {
    let state = createHomeDemoPieceState();
    state = applyHomeDemoEvent(state, {
      id: "blue-road-1",
      type: "place-road",
      playerId: "home-blue",
      target: { edgeId: "29,32" }
    });
    state = applyHomeDemoEvent(state, {
      id: "blue-settlement-1",
      type: "place-settlement",
      playerId: "home-blue",
      target: { nodeId: 32 }
    });
    state = applyHomeDemoEvent(state, {
      id: "blue-city-1",
      type: "place-city",
      playerId: "home-blue",
      target: { nodeId: 32 }
    });

    expect(state.roadsByEdgeId["29,32"]).toEqual({
      edgeId: "29,32",
      playerId: "home-blue"
    });
    expect(state.buildingsByNodeId[32]).toEqual({
      nodeId: 32,
      playerId: "home-blue",
      type: "city"
    });
  });

  it("relinquishes the committed settlement while a city upgrade effect owns its node", () => {
    const cityEvent = {
      id: "blue-city-1",
      type: "place-city",
      playerId: "home-blue",
      target: { nodeId: 32 }
    };
    const committedState = applyHomeDemoEvent(createHomeDemoPieceState(), {
      id: "blue-settlement-1",
      type: "place-settlement",
      playerId: "home-blue",
      target: { nodeId: 32 }
    });
    const effectOwnedState = prepareHomeDemoEventState(
      committedState,
      cityEvent
    );
    expect(effectOwnedState.buildingsByNodeId[32]).toBeUndefined();
    expect(committedState.buildingsByNodeId[32]?.type).toBe("settlement");

    const nextCommittedState = applyHomeDemoEvent(effectOwnedState, cityEvent);
    expect(nextCommittedState.buildingsByNodeId[32]).toEqual({
      nodeId: 32,
      playerId: "home-blue",
      type: "city"
    });
  });

  it("uses a curated board preset with no pre-existing demo pieces", () => {
    expect(HOME_DEMO_BOARD_PRESET.tiles.length).toBeGreaterThan(0);
    expect(HOME_DEMO_BOARD_PRESET.initialPieces).toEqual({
      roadsByEdgeId: {},
      buildingsByNodeId: {}
    });
  });

  it("all authored event targets exist on the curated board", () => {
    const renderMaps = buildRenderMaps(HOME_DEMO_BOARD_PRESET.tiles);

    HOME_DEMO_SCENES.forEach((scene) => {
      Object.values(scene.initialPieces.roadsByEdgeId).forEach((road) => {
        expect(renderMaps.edgeRenderById[road.edgeId]).toBeTruthy();
      });
      Object.values(scene.initialPieces.buildingsByNodeId).forEach((building) => {
        expect(renderMaps.nodeRenderById[String(building.nodeId)]).toBeTruthy();
      });
      scene.events.forEach((event) => {
        if ("edgeId" in event.target) {
          expect(renderMaps.edgeRenderById[event.target.edgeId]).toBeTruthy();
        } else {
          expect(renderMaps.nodeRenderById[String(event.target.nodeId)]).toBeTruthy();
        }
      });
    });
  });

});
