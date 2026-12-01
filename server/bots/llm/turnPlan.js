import { isDeepStrictEqual } from "node:util";
import { countResources } from "../../../lib/game-runtime/moves/resourceCounts.js";
import { MAX_TURN_STEPS } from "./protocol.js";

// An expected event allows a continuation only for moves whose entire normal
// result is known to the seat. A card, turn change or future action defaults to a stop.
function describeChoice({ move, args }) {
  const [target] = args;
  switch (move) {
    case "maritimeTrade":
      return {
        id: `trade:${target.give[0]}:${target.receive[0]}`,
        event: { type: "trade:maritime", data: { give: countResources(target.give), receive: countResources(target.receive) } }
      };
    case "placeRoad":
      return { id: `road:${target}`, event: { type: "build:road", data: { edgeId: target, initialPlacement: false } } };
    case "placeSettlement":
      return { id: `settlement:${target}`, event: { type: "build:settlement", data: { nodeId: target, initialPlacement: false } } };
    case "placeCity":
      return { id: `city:${target}`, event: { type: "build:city", data: { nodeId: target } } };
    case "buyDevCard":
      return { id: "buyDev" };
    case "playDevCardStart":
      return { id: `play:${target}` };
    case "endTurn":
      return { id: "end" };
    default:
      return null;
  }
}

export function getTurnOptions(position, choices) {
  if (position?.phase !== "main" || position.stage !== "postRoll") return null;
  const options = new Map();
  for (const choice of choices) {
    const description = describeChoice(choice);
    // A new move without a stable ID is still available in single-choice mode.
    if (!description || options.has(description.id)) return null;
    options.set(description.id, { choice, event: description.event });
  }
  return options;
}

export function selectTurnStep(actions, options, state, decision) {
  if (!Array.isArray(actions) || actions.length < 1 || actions.length > MAX_TURN_STEPS) return null;
  const [id, ...remaining] = actions;
  const selected = options.get(id);
  if (!selected) return null;
  if (remaining.length && selected.event) {
    decision.turnContinuation = {
      remaining,
      expected: selected.event,
      turn: state.ctx.turn,
      awards: { ...state.G.core.awards },
      nextEventID: (state.G.gameLogSeq ?? 0) + 1
    };
  }
  const { move, args } = selected.choice;
  return [{ move, args }];
}

export function resumeTurnPlan(previous, decision, state, playerID, options) {
  const plan = previous?.turnContinuation;
  if (!plan) return null;
  if (!options || previous.botKey !== decision.botKey || previous.stateID + 1 !== decision.stateID ||
      state.ctx.turn !== plan.turn || state.ctx.currentPlayer !== playerID) return null;
  // A settlement can break another player's longest road without awarding it to anyone.
  if (!isDeepStrictEqual(state.G.core.awards, plan.awards)) return null;
  // Require exactly the expected event. A different trade, a timeout or an
  // additional award announcement gives the seat a fresh decision.
  const log = state.G.gameLog;
  let actual = log?.at(-1);
  if (plan.tableTalk) {
    if (actual?.id !== plan.nextEventID + 1 || actual.type !== "table:talk" ||
        actual.actorId !== playerID || actual.phase !== "main" || actual.turn !== plan.turn ||
        actual.data?.text !== plan.tableTalk) return null;
    actual = log.at(-2);
  }
  if (actual?.id !== plan.nextEventID || actual.actorId !== playerID || actual.turn !== plan.turn ||
      actual.phase !== "main" || actual.forced || actual.type !== plan.expected.type ||
      !isDeepStrictEqual(actual.data, plan.expected.data)) return null;
  return selectTurnStep(plan.remaining, options, state, decision);
}
