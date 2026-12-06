import { readFileSync } from "node:fs";
import { createBalancedDiceState, getBalancedDiceOdds, recordBalancedDiceRoll } from "@settlehex/game-core";
import { describe, expect, it } from "vitest";
import { buildReplayTimeline } from "../../../app/_features/replay/replayTimeline.js";
import { deriveMatchStats } from "../deriveMatchStats.js";
import {
  deriveProductionAnalysis,
  getExpectedProduction,
  selectAnalysisMoments,
} from "../deriveProductionAnalysis.js";
import { buildNotationReplayFile } from "../notationReplay.js";

const participants = [
  { seatId: "0", usernameSnapshot: "Oak", avatarColorSnapshot: "white" },
  { seatId: "1", usernameSnapshot: "Juniper", avatarColorSnapshot: "blue" },
];
const land = (id, number, resource, nodes) => ({ type: "Land", tile: { id, number, resource, nodes } });
// Oak: a settlement on 8-Wood and 6-Brick (10/36 per roll).
// Juniper: a city on 8-Wood and 5-Ore (2 × 5/36 + 2 × 4/36 = 1/2 per roll).
const tiles = [land(41, 8, "Wood", [1, 2]), land(42, 6, "Brick", [1]), land(43, 5, "Ore", [2])];

function baseCore() {
  return {
    phase: "normal",
    players: ["0", "1"],
    playerStateById: { 0: { devCards: [], resources: [] }, 1: { devCards: [], resources: [] } },
    ruleset: { bank: { finite: false } },
    bank: { resources: [] },
    buildingsByNodeId: { 1: { ownerId: "0", type: "settlement" }, 2: { ownerId: "1", type: "city" } },
    awards: { longestRoadOwnerId: null, largestArmyOwnerId: null },
    robberTileId: null,
  };
}

function duelArchive({ diceMode } = {}) {
  const core = baseCore();
  if (diceMode) core.ruleset.diceMode = diceMode;
  const frames = [];
  let gameLog = [];
  const act = (turn, rows, change) => {
    change?.(core);
    gameLog = [...gameLog, ...rows.map(([type, actorId, data = {}], index) => ({ type, actorId, data, turn, phase: "main", id: gameLog.length + index + 1 }))];
    frames.push({ index: frames.length, state: { G: { core: structuredClone(core), tiles, gameLog }, ctx: { turn, phase: "main" } } });
  };
  act(1, []);
  act(1, [["roll", "0", { total: 8 }], ["resource:gain", "0", { resources: { Wood: 1 } }], ["resource:gain", "1", { resources: { Wood: 2 } }]]);
  act(2, [["turn:end", "0"]]);
  act(2, [["roll", "1", { total: 7 }]]);
  act(2, [["robber:move", "1"]], (next) => { next.robberTileId = 41; });
  act(3, [["turn:end", "1"]]);
  act(3, [["roll", "0", { total: 6 }], ["resource:gain", "0", { resources: { Brick: 1 } }]]);
  return frames;
}

const analyse = (frames, seats = participants) =>
  deriveProductionAnalysis({ frames, timeline: buildReplayTimeline({ frames, participants: seats }) });

describe("expected production", () => {
  it("prices a position by the engine's distribution rule, cities and robber included", () => {
    const core = baseCore();
    const expected = getExpectedProduction(core, { tiles });
    expect(expected["0"]).toBeCloseTo(10 / 36);
    expect(expected["1"]).toBeCloseTo(1 / 2);

    const blocked = getExpectedProduction({ ...core, robberTileId: 41 }, { tiles });
    expect(blocked["0"]).toBeCloseTo(5 / 36);
    expect(blocked["1"]).toBeCloseTo(8 / 36);
    expect(getExpectedProduction({ ...core, robberTileId: 41 }, { tiles }, { ignoreRobber: true })).toEqual(expected);
  });
});

describe("deriveProductionAnalysis", () => {
  it("compares the cards each seat received with what its position expected", () => {
    const analysis = analyse(duelArchive());
    const [oak, juniper] = analysis.players;

    expect(analysis.rolls.map(({ total }) => total)).toEqual([8, 7, 6]);
    expect(oak).toMatchObject({ rolls: 3, actual: 2, ratePerRoll: 0.139 });
    expect(oak.expected).toBeCloseTo(10 / 36 + 10 / 36 + 5 / 36, 2);
    expect(oak.luck).toBeCloseTo(2 - 25 / 36, 2);
    expect(juniper.actual).toBe(2);
    expect(juniper.expected).toBeCloseTo(1 / 2 + 1 / 2 + 8 / 36, 2);
    // The robber stood on 8-Wood for the last roll only.
    expect(oak.robberCost).toBeCloseTo(5 / 36, 2);
    expect(juniper.robberCost).toBeCloseTo(10 / 36, 2);
  });

  it("links every roll and robber placement to its replay event", () => {
    const frames = duelArchive();
    const timeline = buildReplayTimeline({ frames, participants });
    const analysis = deriveProductionAnalysis({ frames, timeline });

    for (const roll of analysis.rolls) {
      expect(timeline.events[roll.eventIndex].logEntry).toMatchObject({ type: "roll", data: { total: roll.total } });
    }
    expect(timeline.events[analysis.robberStints[0].eventIndex].logEntry.type).toBe("robber:move");
  });

  it("names the roll that moved the luck balance most and the costliest robber", () => {
    const { swingRoll, costliestRobber } = selectAnalysisMoments(analyse(duelArchive()));

    // The 6 paid Oak a card while Juniper's 8-Wood sat under the robber.
    expect(swingRoll).toMatchObject({ total: 6, favouredId: "0" });
    expect(swingRoll.swing).toBeCloseTo(1 - 5 / 36 + 8 / 36, 2);
    expect(costliestRobber).toMatchObject({ moverId: "1", victimId: "0", rolls: 1, tileId: 41 });
    expect(costliestRobber.cost).toBeCloseTo(5 / 36, 2);
  });

  it("prices duel rolls with the balanced dice deck's odds at that moment", () => {
    const analysis = analyse(duelArchive({ diceMode: "balanced" }));
    // The viewer never sees the deck: rebuild it from the public rolls.
    const deck = createBalancedDiceState(["0", "1"]);
    const playerIds = ["0", "1"];
    recordBalancedDiceRoll(deck, { playerId: "0", playerIds, totalDice: 8 });
    recordBalancedDiceRoll(deck, { playerId: "1", playerIds, totalDice: 7 });
    const odds = getBalancedDiceOdds(deck, { playerId: "0", playerIds });

    expect(analysis.diceOdds).toBe("balanced");
    // A fresh deck is fair, so the first roll prices as usual.
    expect(analysis.rolls[0].byPlayer["0"].rate).toBeCloseTo(10 / 36, 3);
    // After an 8 and a 7, the deck favours a 6: Oak's 6-Brick is worth more
    // than fair dice say, and 8-Wood (under the robber) pays nothing.
    expect(odds[6]).toBeGreaterThan(5 / 36);
    expect(analysis.rolls[2].byPlayer["0"].rate).toBeCloseTo(odds[6], 3);
    expect(analysis.rolls[2].byPlayer["1"].rate).toBeCloseTo(2 * odds[5], 3);
  });

  it("falls back to fair odds when the rolls cannot come from one balanced deck", () => {
    const frames = duelArchive({ diceMode: "balanced" });
    // Two 2s in a row: the deck holds a single 2 until it is reshuffled.
    for (const { state } of frames) {
      for (const entry of state.G.gameLog) if (entry.type === "roll") entry.data.total = 2;
    }
    const analysis = analyse(frames);

    expect(analysis.diceOdds).toBe("mixed");
    expect(analysis.rolls).toHaveLength(3);
    expect(analysis.rolls[2].byPlayer["0"].rate).toBeCloseTo(5 / 36, 3);
  });

  it("returns nothing to show for an archive without seats", () => {
    expect(deriveProductionAnalysis({ frames: [] })).toBeNull();
    expect(selectAnalysisMoments(null)).toEqual({ swingRoll: null, costliestRobber: null });
  });

  it("agrees with the archived log's dice income across a complete game", () => {
    const record = JSON.parse(readFileSync("docs/notation/examples/settlehex-complete.han.json", "utf8"));
    const { frames, replay } = buildNotationReplayFile(record);
    const timeline = buildReplayTimeline({ frames, participants: replay.participants });
    const analysis = deriveProductionAnalysis({ frames, timeline });
    const stats = deriveMatchStats({ match: replay.match, participants: replay.participants, frames, timeline });

    expect(analysis.rolls.length).toBeGreaterThan(50);
    for (const player of analysis.players) {
      const logged = stats.players.find(({ id }) => id === player.id);
      expect(player.actual).toBe(logged.fromDiceTotal);
      expect(player.luck).toBeCloseTo(player.actual - player.expected, 2);
    }
    expect(deriveProductionAnalysis({ frames, timeline })).toEqual(analysis);
  });
});
