// A short, deterministic duel archive: both seats ready, the four opening
// placements, then the first roll. Real reducer, no bot, no randomness beyond
// the fixed seed.
import { CreateGameReducer, InitializeGame } from "boardgame.io/dist/cjs/internal.js";
import { ServerCatan } from "../../serverGame.js";

export function buildDuelOpeningArchive({ seed = "analysis-opening-1" } = {}) {
  const game = { ...ServerCatan, seed };
  const reducer = CreateGameReducer({ game, isClient: false });
  const initialState = InitializeGame({
    game,
    numPlayers: 2,
    setupData: { modeId: "duel", rulesetId: "duel", boardSourceId: "settlegraph-v2-native-v1" },
  });
  let state = initialState;
  const log = [];
  const move = (type, playerID, args = []) => {
    const action = { type: "MAKE_MOVE", payload: { type, args, playerID } };
    const next = reducer(state, action);
    if (next.transients?.error) throw new Error(`${type} failed: ${JSON.stringify(next.transients.error)}`);
    log.push({ _stateID: state._stateID, action });
    state = next;
  };
  move("readyUp", "0");
  move("readyUp", "1");
  while (state.ctx.phase === "placement") {
    const actor = String(state.ctx.currentPlayer);
    move("placeSettlement", actor, [state.G.valids.nodes[0]]);
    move("placeRoad", actor, [state.G.valids.edges[0]]);
  }
  move("rollDice", String(state.ctx.currentPlayer));
  return { initialState, log, finalState: null, lastState: state };
}
