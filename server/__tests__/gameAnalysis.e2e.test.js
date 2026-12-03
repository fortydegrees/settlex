import path from "node:path";
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { CreateGameReducer, InitializeGame } from "boardgame.io/dist/cjs/internal.js";
import { ServerCatan } from "../serverGame.js";
import { SettleGraphV2Client } from "../bots/SettleGraphV2Client.js";
import { SettleGraphV2BotManager } from "../bots/settleGraphV2BotManager.js";
import { runAnalysisInWorkerThread } from "../archive/analysis/createGameAnalysisRunner.js";
import { selectReplayAnalysis } from "../../lib/replays/replayAnalysis.js";
import { readBotModelSelection } from "../../lib/server/bots/modelSelection.js";

const RUN_E2E = process.env.SETTLEHEX_RUN_SETTLEGRAPH_V2_E2E === "1";

// SettleGraph plays both seats of a whole duel through the real reducer; the
// archive is then analysed by the real worker thread and native worker.
async function playBotDuel({ client, seed }) {
  const game = { ...ServerCatan, seed };
  const reducer = CreateGameReducer({ game, isClient: false });
  const initialState = InitializeGame({
    game, numPlayers: 2,
    setupData: { modeId: "duel", rulesetId: "duel", boardSourceId: "settlegraph-v2-native-v1" },
  });
  const manager = new SettleGraphV2BotManager({ client });
  let state = initialState;
  const log = [];
  for (const playerID of ["0", "1"]) {
    const action = { type: "MAKE_MOVE", payload: { type: "readyUp", args: [], playerID } };
    log.push({ _stateID: state._stateID, action });
    state = reducer(state, action);
  }
  for (let guard = 0; guard < 3000 && !state.ctx.gameover; guard += 1) {
    let moved = false;
    for (const playerID of ["0", "1"]) {
      const moves = await manager.chooseMoves(state, playerID);
      for (const { move, args } of moves) {
        const action = { type: "MAKE_MOVE", payload: { type: move, args, playerID } };
        const next = reducer(state, action);
        if (next.transients?.error) throw new Error(`${move} failed`);
        log.push({ _stateID: state._stateID, action });
        state = next;
        moved = true;
      }
      if (moved) break;
    }
    if (!moved) throw new Error(`nobody could move at state ${state._stateID}`);
  }
  return { initialState, log, finalState: state };
}

describe("post-game analysis with the native worker", () => {
  it.runIf(RUN_E2E)("analyses a whole bot duel and finds the bot's own move first every time", async () => {
    const selection = readBotModelSelection();
    const worker = {
      workerPath: process.env.SETTLEHEX_SETTLEGRAPH_V2_WORKER ??
        path.resolve("native/settlegraph/target/release/settlegraph-v2-worker"),
      modelPath: selection.modelPath,
      expectedModel: { ...selection },
      timeoutMs: 10_000,
    };
    const client = new SettleGraphV2Client({ ...worker });
    let archive;
    try {
      archive = await playBotDuel({ client, seed: "analysis-e2e-1" });
    } finally {
      client.close();
    }
    const tail = archive.log.slice(-6).map(({ action }) => `${action.payload.playerID}:${action.payload.type}`);
    expect(archive.finalState.ctx.gameover, `${archive.log.length} moves, phase ${archive.finalState.ctx.phase}, last ${tail}`).toBeTruthy();

    const started = performance.now();
    const outcome = await runAnalysisInWorkerThread({ archive, worker });
    const elapsedMs = performance.now() - started;

    expect(outcome.status).toBe("ready");
    const { analysis } = outcome;
    expect(analysis.model.sha256).toBe(selection.sha256);
    expect(analysis.positions.length).toBeGreaterThan(50);
    let discards = 0;
    for (const position of analysis.positions) {
      expect(Number.isInteger(position.logical)).toBe(true);
      // A discard is ranked one card at a time, which is no single website move.
      if (position.top[0].moves === null) {
        discards += 1;
        expect(position.played).toBeNull();
        continue;
      }
      const detail = () => JSON.stringify({ played: archive.log.slice(position.frame, position.frame + 2).map(({ action }) => action.payload), top: position.top.slice(0, 2) });
      expect(position.played, `frame ${position.frame}: ${detail()}`).not.toBeNull();
      expect(position.played.rank, `frame ${position.frame}`).toBe(1);
    }
    const opening = analysis.positions[0];
    expect(Object.keys(opening.spots).length).toBe(opening.legal);
    const notation = selectReplayAnalysis(analysis, "notation");
    console.info(JSON.stringify({
      moves: archive.log.length,
      positions: analysis.positions.length,
      skipped: analysis.skipped,
      discards,
      notationPositions: notation.positions.length,
      storedBytes: JSON.stringify(analysis).length,
      sentGzipBytes: gzipSync(JSON.stringify(notation)).length,
      elapsedMs: Math.round(elapsedMs),
    }));
  }, 180_000);
});
