import { describe, expect, it } from "vitest";
import {
  GLICKO2_DEFAULTS,
  type PlayerRating,
  deviationAt,
  expectedScore,
  formatRating,
  isProvisional,
  newPlayerRating,
  previewDuel,
  ratePeriod,
  rateDuel,
} from "./glicko2";

const DAY = 24 * 60 * 60 * 1000;
const START = Date.UTC(2026, 11, 1);

const established = (overrides: Partial<PlayerRating> = {}): PlayerRating => ({
  rating: 1500,
  deviation: 60,
  volatility: 0.06,
  lastRatedAt: START,
  ratedGames: 50,
  ...overrides,
});

describe("Glicko-2 maths", () => {
  it("reproduces Glickman's worked example", () => {
    // Glickman (2013), "Example of the Glicko-2 system", τ = 0.5.
    const next = ratePeriod(
      { rating: 1500, deviation: 200, volatility: 0.06 },
      [
        { opponent: established({ rating: 1400, deviation: 30 }), score: 1 },
        { opponent: established({ rating: 1550, deviation: 100 }), score: 0 },
        { opponent: established({ rating: 1700, deviation: 300 }), score: 0 },
      ],
      1
    );
    expect(next.rating).toBeCloseTo(1464.06, 1);
    expect(next.deviation).toBeCloseTo(151.52, 1);
    expect(next.volatility).toBeCloseTo(0.05999, 4);
  });

  it("only grows the deviation over a period without games", () => {
    const next = ratePeriod({ rating: 1620, deviation: 80, volatility: 0.06 }, [], 30);
    expect(next.rating).toBe(1620);
    expect(next.deviation).toBeGreaterThan(80);
    expect(next.volatility).toBe(0.06);
  });

  it("is deterministic", () => {
    const a = rateDuel({ winner: established({ rating: 1580 }), loser: newPlayerRating(), at: START + DAY });
    const b = rateDuel({ winner: established({ rating: 1580 }), loser: newPlayerRating(), at: START + DAY });
    expect(a).toEqual(b);
  });
});

describe("rating a duel", () => {
  it("moves two new players a long way, symmetrically", () => {
    const outcome = rateDuel({ winner: newPlayerRating(), loser: newPlayerRating(), at: START });
    expect(outcome.winnerChange).toBe(107);
    expect(outcome.loserChange).toBe(-107);
    expect(outcome.winner.deviation).toBeLessThan(GLICKO2_DEFAULTS.initialDeviation);
    expect(outcome.winner.ratedGames).toBe(1);
    expect(outcome.winner.lastRatedAt).toBe(START);
  });

  it("moves two settled, evenly matched players a little", () => {
    const outcome = rateDuel({ winner: established(), loser: established(), at: START + DAY });
    expect(outcome.winnerChange).toBe(10);
    expect(outcome.loserChange).toBe(-10);
  });

  it("barely moves a settled player who meets a newcomer, whatever the result", () => {
    const settledWins = rateDuel({ winner: established(), loser: newPlayerRating(), at: START + DAY });
    const newcomerWins = rateDuel({ winner: newPlayerRating(), loser: established(), at: START + DAY });
    expect(settledWins.winnerChange).toBeLessThan(10);
    expect(newcomerWins.loserChange).toBeGreaterThan(-10);
    expect(newcomerWins.winnerChange).toBeGreaterThan(100);
  });

  it("rewards an upset more than an expected win", () => {
    const favourite = established({ rating: 1700 });
    const underdog = established({ rating: 1400 });
    const expected = rateDuel({ winner: favourite, loser: underdog, at: START + DAY });
    const upset = rateDuel({ winner: underdog, loser: favourite, at: START + DAY });
    expect(upset.winnerChange).toBeGreaterThan(expected.winnerChange);
  });

  it("previews the result card's win and loss changes", () => {
    const player = established({ rating: 1540 });
    const opponent = established({ rating: 1500 });
    const preview = previewDuel(player, opponent, START + DAY);
    expect(preview.ifWin).toBe(rateDuel({ winner: player, loser: opponent, at: START + DAY }).winnerChange);
    expect(preview.ifLoss).toBe(rateDuel({ winner: opponent, loser: player, at: START + DAY }).loserChange);
    expect(preview.ifWin).toBeLessThan(-preview.ifLoss);
  });

  it("keeps deviation and volatility inside their bounds", () => {
    let player = established({ deviation: 46 });
    let at = START;
    for (let game = 0; game < 200; game += 1) {
      at += DAY / 20;
      const opponent = established({ lastRatedAt: at });
      player = rateDuel({ winner: player, loser: opponent, at }).winner;
    }
    expect(player.deviation).toBe(GLICKO2_DEFAULTS.minDeviation);
    expect(player.volatility).toBeLessThanOrEqual(GLICKO2_DEFAULTS.maxVolatility);
  });
});

describe("time away and provisional players", () => {
  it("grows deviation with time away, never past the starting deviation", () => {
    const player = established();
    expect(deviationAt(player, START)).toBeCloseTo(60, 5);
    expect(deviationAt(player, START + 30 * DAY)).toBeCloseTo(82.8, 1);
    expect(deviationAt(player, START + 365 * DAY)).toBeCloseTo(208, 0);
    expect(deviationAt(player, START + 20 * 365 * DAY)).toBe(GLICKO2_DEFAULTS.initialDeviation);
  });

  it("ignores a game timestamp earlier than the last rated game", () => {
    expect(deviationAt(established(), START - DAY)).toBeCloseTo(60, 5);
  });

  it("never rates a returning player as less certain than a newcomer", () => {
    const opponent = established();
    const away = (years: number) =>
      established({ rating: 1382, deviation: 204, lastRatedAt: START - years * 365 * DAY });
    const capped = established({ rating: 1382, deviation: GLICKO2_DEFAULTS.initialDeviation, lastRatedAt: START });
    const gain = (player: PlayerRating) => rateDuel({ winner: player, loser: opponent, at: START }).winnerChange;
    // Away long enough that their RD has hit the cap: rated exactly as at the cap.
    expect(gain(away(1))).toBe(gain(capped));
    expect(gain(away(2))).toBe(gain(capped));
    expect(gain(away(10))).toBe(gain(capped));
  });

  it("refuses invalid input rather than storing a NaN rating", () => {
    const ok = established();
    expect(() => rateDuel({ winner: ok, loser: ok, at: Number.NaN })).toThrow(RangeError);
    expect(() => rateDuel({ winner: established({ rating: Number.NaN }), loser: ok, at: START })).toThrow(RangeError);
    expect(() => rateDuel({ winner: ok, loser: established({ lastRatedAt: Number.NaN }), at: START })).toThrow(RangeError);
    expect(() => rateDuel({ winner: ok, loser: established({ deviation: 0 }), at: START })).toThrow(RangeError);
  });

  it("settles a newcomer after about nine games against settled players", () => {
    let player = newPlayerRating();
    let at = START;
    let games = 0;
    while (isProvisional(player, at) && games < 50) {
      const opponent = established({ lastRatedAt: at });
      player = games % 2 === 0
        ? rateDuel({ winner: player, loser: opponent, at }).winner
        : rateDuel({ winner: opponent, loser: player, at }).loser;
      games += 1;
      at += DAY / 24;
    }
    expect(games).toBeGreaterThanOrEqual(8);
    expect(games).toBeLessThanOrEqual(12);
  });

  it("formats provisional ratings with a question mark", () => {
    expect(formatRating(newPlayerRating(), START)).toBe("1500?");
    expect(formatRating(established({ rating: 1532.4 }), START)).toBe("1532");
  });

  it("gives an even chance to equal ratings", () => {
    expect(expectedScore(established(), established(), START)).toBeCloseTo(0.5, 10);
    expect(expectedScore(established({ rating: 1700 }), established(), START)).toBeGreaterThan(0.7);
  });
});
