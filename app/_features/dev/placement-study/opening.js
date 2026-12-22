import { applyBuildRoad, buildableEdges, buildableNodes, createEmptyState } from "@settlehex/game-core";
import { HOME_DEMO_BOARD_PRESET } from "../../home/demo/homeDemoPreset";
import scenario from "../scenarios/new_dev_game.json";
import { getStageTimeoutMs, getTurnTimerMs, TURN_TIMER_PRESETS } from "../../../../server/stagePolicy";

export const methods = [
  { value: "dock", label: "Dock" },
  { value: "nearby", label: "Nearby" },
  { value: "pair", label: "Pair" },
  { value: "instant", label: "Instant" },
];

// Only use the fixture's map. Start with two empty hands and no pieces.
export const { tiles, coreTopology: topology, robberTileId } = HOME_DEMO_BOARD_PRESET;
export const openingCore = createEmptyState(["0", "1"]);
export const pieceLimits = openingCore.ruleset.pieceLimits;
export const corners = buildableNodes(openingCore, topology, "0", { initialPlacement: true });

export function roadsFrom(node) {
  return buildableEdges(openingCore, topology, "0", { initialPlacement: true, fromNodeId: node });
}

export function startOpening(method = "dock", timer = "off", now = 0) {
  return { method, timer, stage: "settlement", node: null, edge: null, started: now };
}

// Use the same island after setup. Deal from a private copy so trying a
// different layout never changes the home demo, a replay or a later run.
function dealHand() {
  const core = structuredClone(scenario.G.core);
  const me = core.playerStateById["0"];
  for (const resource of ["Wood", "Wood", "Wood", "Wood", "Brick", "Brick", "Wheat", "Wheat", "Ore"]) {
    const index = core.bank.resources.indexOf(resource);
    if (index >= 0) me.resources.push(...core.bank.resources.splice(index, 1));
  }
  me.devCards = core.devDeck.splice(0, 4);
  core.playerStateById["1"].devCards = core.devDeck.splice(0, 2);
  return core;
}

export const dealt = dealHand();
export const turnEdges = buildableEdges(dealt, topology, "0", { initialPlacement: false });
export function startHand(timer = "off", now = 0) {
  return { ...startOpening("dock", timer, now), stage: "road", hand: dealt };
}

export function openingLog({ method, stage, node, edge, hand }) {
  if (hand) return stage === "complete" ? [{
    actorId: "0", phase: "main", turn: scenario.ctx.turn, id: 1, type: "build:road", data: { edgeId: edge },
  }] : [];
  if (stage === "settlement" || (method === "pair" && stage !== "complete")) return [];
  const turn = { actorId: "0", phase: "placement", turn: 1 };
  const entries = [{ ...turn, id: 1, type: "build:settlement", data: { initialPlacement: true, nodeId: node } }];
  if (stage === "complete") {
    entries.push({ ...turn, id: 2, type: "build:road", data: { initialPlacement: true, edgeId: edge } });
  }
  return entries;
}

export function remaining(state, now) {
  if (state.timer === "off") return null;
  if (state.stage === "complete") return state.secondsLeft;
  // A pair is one experimental decision, all within the settlement budget.
  const stage = state.method === "pair" ? "settlement" : state.stage;
  const preset = TURN_TIMER_PRESETS[state.timer];
  const limit = state.hand ? getTurnTimerMs(preset) : getStageTimeoutMs("placement:" + stage, preset);
  return Math.max(0, Math.ceil((state.started + limit - now) / 1000));
}

export function clearPreview(state) {
  if (state.stage === "complete") return state;
  if (state.stage === "road" && state.method !== "pair") return { ...state, edge: null };
  return { ...state, stage: "settlement", node: null, edge: null };
}

function accept(state, now) {
  if (state.stage === "settlement" && state.node !== null) {
    return { ...state, stage: "road", started: state.method === "pair" ? state.started : now };
  }
  if (state.stage === "road" && state.edge !== null) {
    const done = { ...state, stage: "complete", secondsLeft: remaining(state, now) };
    if (!state.hand) return done;
    const result = applyBuildRoad(structuredClone(state.hand), topology, state.edge, "0");
    return result.ok ? { ...done, hand: result.state } : state;
  }
  return state;
}

export function changeOpening(state, action) {
  const { type, value, now } = action;
  if (type === "scene" || type === "restart" || type === "timer") {
    const hand = type === "scene" ? value === "hand" : state.hand;
    const timer = type === "timer" ? value : state.timer;
    return hand ? startHand(timer, now) : startOpening(state.method, timer, now);
  }
  if (type === "method") return startOpening(value, state.timer, now);
  if (state.stage === "complete" || remaining(state, now) === 0) return state;
  if (type === "back") return clearPreview(state);
  if (type === "confirm") return accept(state, now);
  if (type === "node" && state.stage === "settlement" && corners.includes(value)) {
    const chosen = { ...state, node: value };
    return state.method === "instant" || state.method === "pair" ? accept(chosen, now) : chosen;
  }
  if (type === "edge" && state.stage === "road" && (state.hand ? turnEdges : roadsFrom(state.node)).includes(value)) {
    const chosen = { ...state, edge: value };
    return state.method === "instant" ? accept(chosen, now) : chosen;
  }
  return state;
}
