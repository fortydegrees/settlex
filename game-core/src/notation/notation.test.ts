import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { CreateGameReducer, InitializeGame } from "boardgame.io/dist/cjs/internal.js";
import { describe, expect, it } from "vitest";
import { createCatanGame } from "../../../lib/game-runtime/Game.js";
import { buildReplayFrames } from "../../../lib/server/replays/buildReplayFrames.js";
import { buildableEdges, buildableNodes } from "../index";
import {
  countHANCheckpoints,
  exportSettleHexNotationArchive,
  replayHAN,
  validateHANSyntax,
  type HANRecord,
} from "../index";

const retainedRecordPath = resolve(
  __dirname,
  "../../../docs/notation/examples/settlehex-complete.han.json",
);

function shortAuthoritativeArchive(tableTalk?: string, { numPlayers = 3, setupData }: { numPlayers?: number; setupData?: unknown } = {}) {
  const game = {
    ...createCatanGame({ includeDebugMoves: false, includeEffects: false, includeServerMoves: true }),
    seed: "notation-maintained-core",
  };
  const reducer = CreateGameReducer({ game, isClient: false });
  const initialState = InitializeGame({ game, numPlayers, setupData });
  let state: any = initialState;
  const log: any[] = [];
  const move = (type: string, playerID: string, args: unknown[] = []) => {
    const action = { type: "MAKE_MOVE", payload: { type, playerID, args } };
    const before = state;
    state = reducer(state, action);
    expect(state._stateID).toBe(before._stateID + 1);
    log.push({ _stateID: before._stateID, action });
  };

  for (const player of initialState.ctx.playOrder) move("readyUp", player);
  while (state.ctx.phase === "placement") {
    const player = state.ctx.currentPlayer;
    const stage = state.ctx.activePlayers[player];
    const core = state.G.core;
    if (stage === "settlement") {
      move("placeSettlement", player, [
        buildableNodes(core, state.G.coreTopology, player, { initialPlacement: true })[0],
        ...(tableTalk && player === "0" && !Object.keys(core.buildingsByNodeId).length
          ? [{ settlehexTableTalk: tableTalk }]
          : []),
      ]);
    } else {
      move("placeRoad", player, [
        buildableEdges(core, state.G.coreTopology, player, {
          initialPlacement: true,
          fromNodeId: core.pendingRoadFromNodeIdByPlayer[player],
        })[0],
      ]);
    }
  }
  move("rollDice", "0");
  return { initialState, log, finalState: state };
}

describe("maintained HAN notation", () => {
  it("counts validated checkpoints for catalogue summaries, including paid-placement pairs", () => {
    const record = JSON.parse(readFileSync(retainedRecordPath, "utf8")) as HANRecord;
    expect(countHANCheckpoints(record)).toBe(2542);
    expect(countHANCheckpoints({ ...record, actions: [], coverage: "prefix", result: null })).toBe(1);
    expect(() => countHANCheckpoints({ ...record, actions: ["E"] })).toThrow(/HAN action 1/);
    expect(() => countHANCheckpoints({ ...record, actions: [] })).toThrow(/winner/);
  });

  it("validates retained complete HAN syntax without applying the game", () => {
    const record = JSON.parse(readFileSync(retainedRecordPath, "utf8")) as HANRecord;
    expect(() => validateHANSyntax(record)).not.toThrow();
    const malformed = { ...record, actions: ["garbage", ...record.actions.slice(1)] };
    expect(() => validateHANSyntax(malformed)).toThrow(/unsupported HAN action/);
    const dangling = { ...record, actions: ["BR"] };
    expect(() => validateHANSyntax(dangling)).toThrow(/dangling buy/);
  });
  it("replays the retained complete authoritative game to its verified result", () => {
    const record = JSON.parse(readFileSync(retainedRecordPath, "utf8")) as HANRecord;
    const states = replayHAN(record);
    expect(record.actions).toHaveLength(2542);
    expect(states[0].phase).toBe("setupSettlement");
    expect(states[states.length - 1].winner).toBe("1");
    expect(states[states.length - 1].points["1"]).toBe(10);
    expect(states[states.length - 1].phase).toBe("finished");
  });

  it("exports real source frames matching the frozen independent setup/roll record", () => {
    const archive = shortAuthoritativeArchive();
    const expected = JSON.parse(readFileSync(resolve(__dirname, "fixtures/settlehex-setup-roll.expected.json"), "utf8"));
    const actual = exportSettleHexNotationArchive(archive, buildReplayFrames);
    expect(actual).toEqual(expected);
    expect(actual.sourceFrames).toBe(archive.log.length + 1);
    expect(actual.record.actions.some((token: string) => /^R\([1-6]\+[1-6]\)$/.test(token))).toBe(true);
  });

  it("exports accepted table talk against the matching logical action without changing the game", () => {
    const archive = shortAuthoritativeArchive("I like this corner.");
    const frames = buildReplayFrames(archive);
    expect(frames[3].state.G.gameLog).not.toContainEqual(expect.objectContaining({ type: "table:talk" }));
    expect(frames[4].state.G.gameLog.at(-1)).toMatchObject({
      type: "table:talk", actorId: "0", data: { text: "I like this corner." },
    });
    const { record } = exportSettleHexNotationArchive(archive, () => frames);
    expect(record.annotations).toEqual({ tableTalk: [
      { afterAction: 1, seat: "1", text: "I like this corner." },
    ] });
    const plain = exportSettleHexNotationArchive(shortAuthoritativeArchive(), buildReplayFrames).record;
    expect(record.actions).toEqual(plain.actions);
    expect(replayHAN(record)).toEqual(replayHAN(plain));
  });

  it("rejects malformed archive history and unsupported rules", () => {
    const archive = shortAuthoritativeArchive();
    const malformed = structuredClone(archive);
    delete malformed.log[0]._stateID;
    expect(() => exportSettleHexNotationArchive(malformed, buildReplayFrames)).toThrow(/log state ID/);

    const unsupported = structuredClone(archive);
    unsupported.initialState.G.core.ruleset.devCardsEnabled = false;
    expect(() => exportSettleHexNotationArchive(unsupported, buildReplayFrames)).toThrow(/development-card rule/);
  });

  it("records a custom victory target and discard limit, and replays to them", () => {
    const custom = exportSettleHexNotationArchive(
      shortAuthoritativeArchive(undefined, { numPlayers: 2, setupData: { rules: { victoryPointsToWin: 10, discardLimit: 7 } } }),
      buildReplayFrames,
    ).record;
    expect(custom).toMatchObject({ version: 2, rules: "duel-friendly-omniscient-prototype-1", overrides: { victory: 10, discardAbove: 7 } });
    expect(() => replayHAN(custom)).not.toThrow();

    const duel = exportSettleHexNotationArchive(shortAuthoritativeArchive(undefined, { numPlayers: 2 }), buildReplayFrames).record;
    expect(duel.version).toBe(1);
    expect(duel).not.toHaveProperty("overrides");
  });

  it("plays a record to its overridden victory target and discard limit", () => {
    const record = JSON.parse(readFileSync(retainedRecordPath, "utf8")) as HANRecord;
    // The retained game is won at exactly 10 points, after explicit discards.
    expect(() => replayHAN({ ...record, version: 2, overrides: { victory: 11 } })).toThrow(/winner/);
    expect(() => replayHAN({ ...record, version: 2, overrides: { victory: 9 } })).toThrow(/after victory/);
    expect(() => replayHAN({ ...record, version: 2, overrides: { discardAbove: 30 } })).toThrow(/discard/);
  });

  it("keeps overrides out of version 1 and requires real ones in version 2", () => {
    const record = JSON.parse(readFileSync(retainedRecordPath, "utf8")) as HANRecord;
    expect(() => validateHANSyntax({ ...record, overrides: { victory: 12 } })).toThrow(/version 1/);
    expect(() => validateHANSyntax({ ...record, version: 2 })).toThrow(/must override/);
    expect(() => validateHANSyntax({ ...record, version: 2, overrides: {} })).toThrow(/unsupported rule override/);
    expect(() => validateHANSyntax({ ...record, version: 2, overrides: { victory: 10 } })).toThrow(/other than the profile/);
    expect(() => validateHANSyntax({ ...record, version: 2, overrides: { robber: 3 } as never })).toThrow(/unsupported rule override/);
  });

  it("does not mark a missing terminal archive as complete", () => {
    const archive = shortAuthoritativeArchive();
    const noFinal = { initialState: archive.initialState, log: archive.log };
    const result = exportSettleHexNotationArchive(noFinal, buildReplayFrames);
    expect(result.record.coverage).toBe("prefix");
    expect(result.record.result).toBeNull();
  });
});
