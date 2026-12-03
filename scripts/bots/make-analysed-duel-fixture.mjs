#!/usr/bin/env node
// Regenerates app/_features/dev/fixtures/analysedBotDuel.json: a SettleGraph
// duel exported as a notation record, with its post-game analysis keyed to
// the notation frames. Seat 1 sometimes plays a weaker choice on purpose, so
// the replay's analysis overlays have missed moves to show.
//
//   SETTLEHEX_BOT_MODEL_MANIFEST=.local/bot/current.json \
//   SETTLEHEX_SETTLEGRAPH_V2_WORKER=<worker with the analyse mode> \
//   node scripts/bots/make-analysed-duel-fixture.mjs [seed] [out]
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
import { exportSettleHexNotationArchive } from "@settlehex/game-core";
import { ServerCatan } from "../../server/serverGame.js";
import { SettleGraphV2Client } from "../../server/bots/SettleGraphV2Client.js";
import { SettleGraphV2BotManager } from "../../server/bots/settleGraphV2BotManager.js";
import { analyseArchivedGame } from "../../server/archive/analysis/analyseArchivedGame.js";
import { selectReplayAnalysis } from "../../lib/replays/replayAnalysis.js";
import { buildReplayFrames } from "../../lib/server/replays/buildReplayFrames.js";
import { readBotModelSelection } from "../../lib/server/bots/modelSelection.js";

const require = createRequire(import.meta.url);
const { CreateGameReducer, InitializeGame } = require("boardgame.io/dist/cjs/internal.js");

const seed = process.argv[2] ?? "analysis-dev-1";
const out = process.argv[3] ?? new URL("../../app/_features/dev/fixtures/analysedBotDuel.json", import.meta.url);
const selection = readBotModelSelection();
const client = new SettleGraphV2Client({
  workerPath: process.env.SETTLEHEX_SETTLEGRAPH_V2_WORKER,
  modelPath: selection.modelPath,
  expectedModel: { ...selection },
  timeoutMs: 10_000,
});
const game = { ...ServerCatan, seed };
const reducer = CreateGameReducer({ game, isClient: false });
const initialState = InitializeGame({
  game, numPlayers: 2,
  setupData: { modeId: "duel", rulesetId: "duel", boardSourceId: "settlegraph-v2-native-v1" },
});
const manager = new SettleGraphV2BotManager({ client });
let state = initialState;
const log = [];
const play = (payload) => {
  const action = { type: "MAKE_MOVE", payload };
  const next = reducer(state, action);
  if (next.transients?.error) throw new Error(`${payload.type} failed`);
  log.push({ _stateID: state._stateID, action });
  state = next;
};

try {
  for (const playerID of ["0", "1"]) play({ type: "readyUp", args: [], playerID });
  for (let guard = 0; guard < 3000 && !state.ctx.gameover; guard += 1) {
    let moved = false;
    for (const playerID of ["0", "1"]) {
      let chosen = await manager.chooseMoves(state, playerID);
      const single = chosen.length === 1 ? chosen[0].move : null;
      if (playerID === "1" && ["placeSettlement", "moveRobber", "placeCity"].includes(single)) {
        const ranked = (await client.analyse({ playerId: playerID, state })).actions
          .filter((action) => action.plannedMoves?.length);
        const pick = ranked[Math.min(single === "placeCity" ? 1 : 3, ranked.length - 1)];
        if (pick) chosen = pick.plannedMoves;
      }
      for (const { move, args } of chosen) {
        play({ type: move, args, playerID });
        moved = true;
      }
      if (moved) break;
    }
    if (!moved) throw new Error(`nobody could move at state ${state._stateID}`);
  }
  const archive = { initialState, log, finalState: state };
  const analysis = await analyseArchivedGame({
    archive,
    analyse: (request) => client.analyse(request),
    model: { sha256: selection.sha256, checkpoint: selection.checkpoint },
  });
  const { record } = exportSettleHexNotationArchive(archive, () => buildReplayFrames({ ...archive, readOnly: true }));
  const fixture = { seed, winner: state.ctx.gameover, record, analysis: selectReplayAnalysis(analysis, "notation") };
  writeFileSync(out, JSON.stringify(fixture));
  console.log(JSON.stringify({ moves: log.length, positions: fixture.analysis.positions.length, winner: state.ctx.gameover }));
} finally {
  client.close();
}
