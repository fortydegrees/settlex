import { CreateGameReducer, InitializeGame } from "boardgame.io/dist/cjs/internal.js";
import { createCatanGame } from "../../../../lib/game-runtime/Game";
import { maskEffectsPlayerView } from "../../../../lib/game-runtime/setup/effectsPlayerView";
import { getBotFallbackMove } from "../../../../server/stagePolicy";
import { buildLlmDecision } from "../../../../server/bots/llm/decision";

const game = createCatanGame({ includeDebugMoves: false, includeServerMoves: true });
const reduce = CreateGameReducer({ game, isClient: false });

export function play(state, playerID, { move, args = [] }) {
  if (state.ctx.gameover || state.ctx.activePlayers?.[playerID] == null) return state;
  const next = reduce(state, { type: "MAKE_MOVE", payload: { type: move, args, playerID } });
  return next.transients?.error || next._stateID === state._stateID ? state : next;
}

export function startPractice({ seed, timed = false, scene } = {}) {
  const example = scene === "hand" || scene === "seven" || scene === "trade";
  if (example) seed = scene === "seven" ? "example14" : "example0";
  const init = InitializeGame({
    game: { ...game, seed },
    numPlayers: 2,
    setupData: { modeId: "duel", gameSettings: { turnTimer: timed ? "standard" : "off" } },
  });
  let state = play(play(init, "0", { move: "readyUp" }), "1", { move: "readyUp" });
  if (!example) return state;

  // Exercise real legal opening moves. Only the deal is staged, including
  // withdrawing cards from the supply. The seeded roll is a normal move.
  for (let i = 0; i < 8; i++) {
    const id = state.ctx.currentPlayer;
    state = play(state, id, chooseMove(state, id));
  }
  const core = structuredClone(state.G.core);
  const me = core.playerStateById["0"];
  function deal(deck, hand, card) {
    const index = deck.indexOf(card);
    if (index >= 0) hand.push(...deck.splice(index, 1));
  }
  if (scene === "trade") {
    // Seed a surplus, then let the opponent pick its own legal trade and build.
    const hand = core.playerStateById["1"].resources;
    for (let i = 0; i < 2; i++) deal(core.bank.resources, hand, "Wood");
    const dealt = { ...state, G: { ...state.G, core } };
    return play(play(dealt, "0", { move: "rollDice" }), "0", { move: "endTurn" });
  }
  const supply =
    scene === "hand"
      ? { Wood: 6, Brick: 3, Sheep: 3, Wheat: 4, Ore: 5 }
      : { Wood: 2, Brick: 2, Sheep: 2, Wheat: 2, Ore: 2 };
  for (const [card, count] of Object.entries(supply)) {
    for (let i = me.resources.filter((c) => c === card).length; i < count; i++) {
      deal(core.bank.resources, me.resources, card);
    }
  }
  if (scene === "hand") {
    for (const card of ["knight", "monopoly", "roadBuilding", "yearOfPlenty"])
      deal(core.devDeck, me.devCards, card);
  }
  return { ...state, G: { ...state.G, core } };
}

// Only keep the perspective shown at that instant. Never store the random
// plugin, hidden hands or future log entries in the phone's playback frames.
export function viewFor(state, playerID) {
  const { G, ctx, _stateID, plugins } = state;
  return {
    G: game.playerView({ G, ctx, playerID }),
    ctx,
    _stateID,
    playerID,
    isActive: !ctx.gameover && ctx.activePlayers?.[playerID] != null,
    plugins: { effects: { data: maskEffectsPlayerView({ data: plugins.effects.data, playerID }) } },
  };
}

// The existing seat observation provides legal moves. Score them locally,
// without sending a position to a provider or consulting the other hand.
export function chooseMove(state, playerID) {
  const frame = viewFor(state, playerID);
  const { G, ctx } = frame;
  if (ctx.activePlayers[playerID] === "robberDiscard") return { move: "autoDiscard" };
  const { board, choices } = buildLlmDecision(frame, playerID);
  const { core, coreTopology } = G;
  const cards = core.playerStateById[playerID].resources;
  const costs = core.ruleset.buildCosts;
  const pips = (roll) => (roll ? 6 - Math.abs(roll - 7) : 0);
  const site = (node) => board.landTiles.reduce((n, t) => n + (t.nodeIds.includes(node) ? pips(t.roll) : 0), 0);
  const hand = (resource) => cards.filter((card) => card === resource).length;
  function score({ move, args: [target] }) {
    switch (move) {
      case "placeSettlement":
        return 150 + site(target);
      case "placeCity":
        return 125 + site(target);
      case "rollDice":
        return 110;
      case "playDevCardStart":
        return 100;
      case "buyDevCard":
        return 73;
      case "placeRoad":
      case "placeRoadFromDevCard":
        return (
          50 +
          Math.max(...coreTopology.edgeNodes[target].map((id) => (core.buildingsByNodeId[id] ? 0 : site(id))))
        );
      case "moveRobber": {
        const tile = board.landTiles.find((t) => t.tileId === target);
        return tile.nodeIds.reduce((s, n) => {
          const building = core.buildingsByNodeId[n];
          return s + (building ? (building.ownerId === playerID ? -2 : 1) * pips(tile.roll) : 0);
        }, 0);
      }
      case "maritimeTrade": {
        const {
          give,
          receive: [want],
        } = target;
        if (give[0] === want) return -1;
        for (const cost of [costs.city, costs.settlement, costs.devCard, costs.road]) {
          if ((cost?.[want] ?? 0) <= hand(want)) continue;
          if (
            Object.entries(cost).every(
              ([r, n]) => hand(r) + (r === want ? 1 : 0) - (r === give[0] ? give.length : 0) >= n,
            )
          )
            return 70;
        }
        return hand(want) === 0 && hand(give[0]) > give.length ? 20 : -1;
      }
      default:
        return 0;
    }
  }
  return (
    choices.reduce((best, c) => (!best || score(c) > score(best) ? c : best), null) ?? {
      move: getBotFallbackMove(state),
    }
  );
}
