import { edgeId } from "@settlehex/game-core";

// Expand only the sites actually selected, keeping an executable prefix if a
// later selection is unusable. The normal bot timer dispatches one piece per tick.
export function openingSteps(opening, placements, orderPos) {
  const sites = new Map(opening.sites);
  const steps = [];
  for (const { node, roadTo } of (placements ?? []).slice(0, opening.maxPairs)) {
    const destinations = sites.get(node);
    if (!destinations) break;
    steps.push({ orderPos, move: "placeSettlement", location: node });
    if (!destinations.includes(roadTo)) break;
    steps.push({ orderPos, move: "placeRoad", location: edgeId(node, roadTo) });
    orderPos++;
  }
  return steps;
}

export function playOpeningStep(steps, choices, decision) {
  const [step, ...rest] = steps;
  if (!step) return null;
  const choice = choices.find(({ move, args }) => move === step.move && args[0] === step.location);
  if (!choice) return null;
  if (rest.length) decision.continuation = { last: step, rest };
  return [{ move: choice.move, args: choice.args }];
}

export function resumeOpening(state, playerID, previous, decision, choices) {
  const plan = previous?.continuation;
  if (!plan || previous.botKey !== decision.botKey || previous.stateID + 1 !== decision.stateID) return null;
  const { ctx, G } = state;
  if (ctx.gameover || ctx.phase !== "placement" || ctx.currentPlayer !== playerID ||
      ctx.playOrderPos !== plan.rest[0].orderPos) return null;

  // A timeout could have advanced the same revision by placing a different piece.
  const last = plan.last;
  const applied = last.move === "placeSettlement"
    ? G.core.pendingRoadFromNodeIdByPlayer[playerID] === last.location
    : G.core.roadsByEdgeId[last.location] === playerID;
  return applied ? playOpeningStep(plan.rest, choices, decision) : null;
}
