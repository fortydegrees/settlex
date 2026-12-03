import {
  applyResourceDistribution,
  createBalancedDiceState,
  getBalancedDiceOdds,
  recordBalancedDiceRoll,
} from "@settlehex/game-core";
import { getGameLogEntryKey } from "../shared/gameText.js";

// Post-game production analysis: how many cards each seat should have expected
// from the dice, how many it actually got, and what the robber cost it.
//
// Everything is priced by the engine's own distribution rule, so robber
// blocking, cities and finite-bank shortages count exactly as they did in the
// match. Duels draw from a balanced dice deck, so each roll is priced with
// the odds that deck had at that moment, not fair 2d6. The result is a pure
// function of the replay frames: no randomness, no clock, no bot.

const PRODUCTION_TOTALS = [2, 3, 4, 5, 6, 8, 9, 10, 11, 12];
export const rollProbability = (total) =>
  Number.isInteger(total) && total >= 2 && total <= 12 ? (6 - Math.abs(7 - total)) / 36 : 0;

const FAIR_ODDS = Object.fromEntries(PRODUCTION_TOTALS.map((total) => [total, rollProbability(total)]));

const seatId = (id) => (id == null ? null : String(id));
const round = (value) => Math.round(value * 1000) / 1000;

const readBoard = (state) => {
  const { coreTopology, tiles } = state?.G ?? {};
  return coreTopology?.tiles ? coreTopology : tiles ? { tiles } : null;
};

/** Cards each seat receives if `total` is rolled now, by the engine's rule. */
export function getRollYield(core, board, total) {
  const yieldByPlayer = Object.fromEntries((core?.players ?? []).map((id) => [seatId(id), 0]));
  if (total === 7 || !core || !board) return yieldByPlayer;
  const result = applyResourceDistribution(structuredClone(core), board, total);
  if (!result.ok) return null;
  for (const { playerId } of result.distributions) {
    const id = seatId(playerId);
    yieldByPlayer[id] = (yieldByPlayer[id] ?? 0) + 1;
  }
  return yieldByPlayer;
}

/**
 * Expected cards per roll for each seat in this position (a 7 yields nothing).
 * `ignoreRobber` prices the same position with the robber lifted. `odds` maps
 * each total to its chance on this roll; fair 2d6 by default.
 */
export function getExpectedProduction(core, board, { ignoreRobber = false, odds = FAIR_ODDS } = {}) {
  const position = ignoreRobber ? { ...core, robberTileId: null } : core;
  const expected = Object.fromEntries((core?.players ?? []).map((id) => [seatId(id), 0]));
  for (const total of PRODUCTION_TOTALS) {
    const yieldByPlayer = getRollYield(position, board, total);
    if (!yieldByPlayer) return null;
    for (const [id, cards] of Object.entries(yieldByPlayer)) {
      expected[id] = (expected[id] ?? 0) + (odds[total] ?? 0) * cards;
    }
  }
  return expected;
}

// One row per public log entry, with the frame that first carries it. Older
// native archives can contain undo: keep only the surviving log branch.
function readLog(frames) {
  const rows = [];
  for (const [frameIndex, { state }] of frames.entries()) {
    const entries = state?.G?.gameLog;
    if (!Array.isArray(entries)) continue;
    if (entries.length < rows.length) rows.length = entries.length;
    for (let index = rows.length; index < entries.length; index += 1) {
      rows.push({ entry: entries[index], index, frameIndex });
    }
  }
  return rows;
}

// The replay masks the balanced deck, but the deck is a function of the public
// rolls: rebuild it roll by roll with the engine's own rule. A roll the deck
// could not have produced (a hand-edited or inconsistent record) drops the
// rest of the game back to fair odds rather than guessing.
function createDiceOdds(ruleset, playerIds) {
  if (ruleset?.diceMode !== "balanced") {
    return { mode: () => "fair", oddsFor: () => FAIR_ODDS, record() {} };
  }
  let deck = createBalancedDiceState(playerIds);
  let mismatched = false;
  return {
    mode: () => (mismatched ? "mixed" : "balanced"),
    oddsFor: (playerId) => (deck ? getBalancedDiceOdds(deck, { playerId, playerIds }) : FAIR_ODDS),
    record(playerId, totalDice) {
      if (!deck) return;
      try {
        recordBalancedDiceRoll(deck, { playerId, playerIds, totalDice });
      } catch {
        deck = null;
        mismatched = true;
      }
    },
  };
}

function eventFor(timeline, frames, { entry, index, frameIndex }) {
  const cursor = timeline?.logEventIndexByKey?.[getGameLogEntryKey(entry, index)];
  const event = timeline?.events?.[cursor];
  return event && event.frameIndex === frames[frameIndex]?.index ? event : null;
}

/**
 * @returns {{
 *   diceOdds: "fair" | "balanced" | "mixed",
 *   players: Array<{ id: string, rolls: number, expected: number, actual: number,
 *     luck: number, robberCost: number, ratePerRoll: number }>,
 *   rolls: Array<{ eventIndex: number|null, turn: number|null, total: number, rollerId: string|null,
 *     byPlayer: Record<string, { rate: number, actual: number, robberCost: number,
 *       expectedSoFar: number, actualSoFar: number, luckSoFar: number }> }>,
 *   robberStints: Array<{ moverId: string|null, eventIndex: number|null, turn: number|null,
 *     tileId: number|null, rolls: number, costByPlayer: Record<string, number> }>,
 * } | null}
 */
export function deriveProductionAnalysis({ frames = [], timeline = null } = {}) {
  const finalCore = frames.at(-1)?.state?.G?.core;
  const playerIds = (finalCore?.players ?? timeline?.players?.map(({ id }) => id) ?? []).map(seatId);
  if (!playerIds.length) return null;

  const zero = () => Object.fromEntries(playerIds.map((id) => [id, 0]));
  const expectedSoFar = zero();
  const actualSoFar = zero();
  const robberCostSoFar = zero();
  const rollCount = zero();
  const rolls = [];
  const robberStints = [];
  let stint = null;
  const dice = createDiceOdds(finalCore?.ruleset, playerIds);

  for (const row of readLog(frames)) {
    const { entry, frameIndex } = row;
    if (entry?.type === "robber:move") {
      const event = eventFor(timeline, frames, row);
      stint = {
        moverId: seatId(entry.actorId),
        eventIndex: event?.eventIndex ?? null,
        turn: event?.displayTurn ?? event?.turn ?? null,
        tileId: frames[frameIndex]?.state?.G?.core?.robberTileId ?? null,
        rolls: 0,
        costByPlayer: zero(),
      };
      robberStints.push(stint);
      continue;
    }
    if (entry?.type !== "roll") continue;

    const total = entry.data?.total ?? (Array.isArray(entry.data?.dice) ? entry.data.dice[0] + entry.data.dice[1] : null);
    const before = frames[frameIndex - 1]?.state;
    const core = before?.G?.core;
    const board = readBoard(before);
    if (!Number.isInteger(total) || total < 2 || total > 12) continue;
    const rollerId = seatId(entry.actorId ?? core?.turn?.currentPlayerId);
    const odds = dice.oddsFor(rollerId);
    dice.record(rollerId, total);
    if (!core || !board) continue;

    const rate = getExpectedProduction(core, board, { odds });
    const unblocked = getExpectedProduction(core, board, { ignoreRobber: true, odds });
    const actual = getRollYield(core, board, total);
    if (!rate || !unblocked || !actual) continue;

    const event = eventFor(timeline, frames, row);
    const byPlayer = {};
    for (const id of playerIds) {
      const robberCost = Math.max(0, (unblocked[id] ?? 0) - (rate[id] ?? 0));
      expectedSoFar[id] += rate[id] ?? 0;
      actualSoFar[id] += actual[id] ?? 0;
      robberCostSoFar[id] += robberCost;
      rollCount[id] += 1;
      if (stint) stint.costByPlayer[id] += robberCost;
      byPlayer[id] = {
        rate: round(rate[id] ?? 0),
        actual: actual[id] ?? 0,
        robberCost: round(robberCost),
        expectedSoFar: round(expectedSoFar[id]),
        actualSoFar: actualSoFar[id],
        luckSoFar: round(actualSoFar[id] - expectedSoFar[id]),
      };
    }
    if (stint) stint.rolls += 1;
    rolls.push({
      eventIndex: event?.eventIndex ?? null,
      turn: event?.displayTurn ?? event?.turn ?? null,
      total,
      rollerId,
      byPlayer,
    });
  }

  for (const robberStint of robberStints) {
    for (const id of playerIds) robberStint.costByPlayer[id] = round(robberStint.costByPlayer[id]);
  }

  return {
    diceOdds: dice.mode(),
    players: playerIds.map((id) => ({
      id,
      rolls: rollCount[id],
      expected: round(expectedSoFar[id]),
      actual: actualSoFar[id],
      luck: round(actualSoFar[id] - expectedSoFar[id]),
      robberCost: round(robberCostSoFar[id]),
      ratePerRoll: rolls.at(-1)?.byPlayer[id]?.rate ?? 0,
    })),
    rolls,
    robberStints,
  };
}

/**
 * The analysis moments worth a "Watch" link. Each names a seat and an event.
 * `swingRoll` is the single roll that moved the luck balance between the
 * seats the most; `costliestRobber` is the placement that cost an opponent
 * the most expected cards while it stood.
 */
export function selectAnalysisMoments(analysis) {
  if (!analysis) return { swingRoll: null, costliestRobber: null };
  // Decision (open for David): a roll's swing is the gap between the seat it
  // favoured most and the seat it favoured least, each measured as cards
  // received minus that seat's expected cards per roll. In a duel this is
  // "how far that roll moved the luck balance". Ties keep the earlier roll.
  let swingRoll = null;
  for (const roll of analysis.rolls) {
    const surprises = Object.entries(roll.byPlayer).map(([id, { actual, rate }]) => ({ id, surprise: actual - rate }));
    if (surprises.length < 2) continue;
    surprises.sort((first, second) => second.surprise - first.surprise);
    const swing = round(surprises[0].surprise - surprises.at(-1).surprise);
    if (swing > 0 && (!swingRoll || swing > swingRoll.swing)) {
      swingRoll = { ...roll, swing, favouredId: surprises[0].id };
    }
  }

  let costliestRobber = null;
  for (const stint of analysis.robberStints) {
    for (const [victimId, cost] of Object.entries(stint.costByPlayer)) {
      if (victimId === stint.moverId || cost <= 0) continue;
      if (!costliestRobber || cost > costliestRobber.cost) {
        costliestRobber = { ...stint, victimId, cost };
      }
    }
  }
  return { swingRoll, costliestRobber };
}
