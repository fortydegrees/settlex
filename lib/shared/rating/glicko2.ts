/**
 * Glicko-2 ratings for SettleHex duels: a proposal, not wired into anything.
 *
 * See docs/proposals/rating-system.md for the decision memo. This module is
 * pure and deterministic: callers pass every timestamp in, nothing reads the
 * clock, and the same games in the same order always give the same ratings.
 *
 * Maths: Mark Glickman, "Example of the Glicko-2 system" (2013). Like Lichess,
 * each game is its own rating period, and the time since a player's last rated
 * game counts as a fractional number of periods when their deviation grows.
 */

export interface Glicko2Config {
  /** Rating given to a new player. */
  initialRating: number;
  /** Rating deviation (RD) given to a new player; also the RD ceiling. */
  initialDeviation: number;
  /** Volatility given to a new player. */
  initialVolatility: number;
  /** System constant τ: smaller values keep volatility from swinging. */
  tau: number;
  /** Length of one rating period. Only affects RD growth while inactive. */
  ratingPeriodMs: number;
  /** RD never falls below this, so frequent players keep moving. */
  minDeviation: number;
  /** Volatility never rises above this. */
  maxVolatility: number;
  /** A player is provisional while their current RD is above this. */
  provisionalDeviation: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

export const GLICKO2_DEFAULTS: Readonly<Glicko2Config> = Object.freeze({
  initialRating: 1500,
  // Narrower than chess's usual 350: dice keep Catan skill gaps small, so a
  // wide prior would let one lucky first game swing a newcomer by 160 points.
  initialDeviation: 250,
  initialVolatility: 0.06,
  tau: 0.5,
  ratingPeriodMs: DAY_MS,
  minDeviation: 45,
  maxVolatility: 0.1,
  provisionalDeviation: 110,
});

/** One player's stored rating. Everything a database row would hold. */
export interface PlayerRating {
  rating: number;
  deviation: number;
  volatility: number;
  /** Epoch milliseconds of the last rated game, or null if none yet. */
  lastRatedAt: number | null;
  ratedGames: number;
}

/** 1 for a win, 0 for a loss. SettleHex duels have no draws, but the maths allows 0.5. */
export type Score = 0 | 0.5 | 1;

export interface GameResult {
  opponent: PlayerRating;
  score: Score;
}

/** Glicko-2's internal scale factor: 400 / ln(10). */
const SCALE = 173.7178;
const CONVERGENCE = 0.000001;

const resolveConfig = (config?: Partial<Glicko2Config>): Glicko2Config => ({
  ...GLICKO2_DEFAULTS,
  ...config,
});

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const toMu = (rating: number, config: Glicko2Config) =>
  (rating - config.initialRating) / SCALE;
const toPhi = (deviation: number) => deviation / SCALE;
const fromMu = (mu: number, config: Glicko2Config) => mu * SCALE + config.initialRating;
const fromPhi = (phi: number) => phi * SCALE;

const g = (phi: number) => 1 / Math.sqrt(1 + (3 * phi * phi) / (Math.PI * Math.PI));
const expectation = (mu: number, muJ: number, phiJ: number) =>
  1 / (1 + Math.exp(-g(phiJ) * (mu - muJ)));

export const newPlayerRating = (config?: Partial<Glicko2Config>): PlayerRating => {
  const resolved = resolveConfig(config);
  return {
    rating: resolved.initialRating,
    deviation: resolved.initialDeviation,
    volatility: resolved.initialVolatility,
    lastRatedAt: null,
    ratedGames: 0,
  };
};

/** Rating periods since the player's last rated game; 0 for a new player or a clock skew. */
export const elapsedPeriods = (
  player: PlayerRating,
  at: number,
  config?: Partial<Glicko2Config>
): number => {
  if (player.lastRatedAt == null) return 0;
  const resolved = resolveConfig(config);
  return Math.max(0, (at - player.lastRatedAt) / resolved.ratingPeriodMs);
};

/** The player's RD as of `at`: it grows while they are away, up to the initial RD. */
export const deviationAt = (
  player: PlayerRating,
  at: number,
  config?: Partial<Glicko2Config>
): number => {
  const resolved = resolveConfig(config);
  const phi = toPhi(player.deviation);
  const periods = elapsedPeriods(player, at, resolved);
  const grown = Math.sqrt(phi * phi + periods * player.volatility * player.volatility);
  return clamp(fromPhi(grown), resolved.minDeviation, resolved.initialDeviation);
};

export const isProvisional = (
  player: PlayerRating,
  at: number,
  config?: Partial<Glicko2Config>
): boolean => deviationAt(player, at, config) > resolveConfig(config).provisionalDeviation;

/** Chance that `player` beats `opponent` at time `at`, from the player's point of view. */
export const expectedScore = (
  player: PlayerRating,
  opponent: PlayerRating,
  at: number,
  config?: Partial<Glicko2Config>
): number => {
  const resolved = resolveConfig(config);
  return expectation(
    toMu(player.rating, resolved),
    toMu(opponent.rating, resolved),
    toPhi(deviationAt(opponent, at, resolved))
  );
};

/** Step 5 of Glickman's paper: the new volatility, by the Illinois method. */
const nextVolatility = (phi: number, sigma: number, v: number, delta: number, tau: number) => {
  const a = Math.log(sigma * sigma);
  const f = (x: number) => {
    const ex = Math.exp(x);
    const denominator = phi * phi + v + ex;
    return (ex * (delta * delta - phi * phi - v - ex)) / (2 * denominator * denominator) - (x - a) / (tau * tau);
  };

  let lower = a;
  let upper: number;
  if (delta * delta > phi * phi + v) {
    upper = Math.log(delta * delta - phi * phi - v);
  } else {
    let k = 1;
    while (f(a - k * tau) < 0) k += 1;
    upper = a - k * tau;
  }

  let fLower = f(lower);
  let fUpper = f(upper);
  while (Math.abs(upper - lower) > CONVERGENCE) {
    const candidate = lower + ((lower - upper) * fLower) / (fUpper - fLower);
    const fCandidate = f(candidate);
    if (fCandidate * fUpper <= 0) {
      lower = upper;
      fLower = fUpper;
    } else {
      fLower /= 2;
    }
    upper = candidate;
    fUpper = fCandidate;
  }
  return Math.exp(lower / 2);
};

/**
 * Rate one player over one rating period of results.
 *
 * `periods` is how many rating periods the update covers: 1 reproduces
 * Glickman's paper; per-game updates pass the time since the last rated game.
 * Opponents' deviations should already be their deviation at game time.
 * Bounds (RD floor and ceiling, volatility cap) are not applied here.
 */
export const ratePeriod = (
  player: Pick<PlayerRating, "rating" | "deviation" | "volatility">,
  results: readonly GameResult[],
  periods: number,
  config?: Partial<Glicko2Config>
): { rating: number; deviation: number; volatility: number } => {
  const resolved = resolveConfig(config);
  const mu = toMu(player.rating, resolved);
  const phi = toPhi(player.deviation);
  const sigma = player.volatility;

  if (results.length === 0) {
    return {
      rating: player.rating,
      deviation: fromPhi(Math.sqrt(phi * phi + periods * sigma * sigma)),
      volatility: sigma,
    };
  }

  let inverseV = 0;
  let improvement = 0;
  for (const { opponent, score } of results) {
    const muJ = toMu(opponent.rating, resolved);
    const phiJ = toPhi(opponent.deviation);
    const gJ = g(phiJ);
    const e = expectation(mu, muJ, phiJ);
    inverseV += gJ * gJ * e * (1 - e);
    improvement += gJ * (score - e);
  }
  const v = 1 / inverseV;
  const delta = v * improvement;

  const newSigma = nextVolatility(phi, sigma, v, delta, resolved.tau);
  const phiStar = Math.sqrt(phi * phi + periods * newSigma * newSigma);
  const newPhi = 1 / Math.sqrt(1 / (phiStar * phiStar) + 1 / v);
  const newMu = mu + newPhi * newPhi * improvement;

  return {
    rating: fromMu(newMu, resolved),
    deviation: fromPhi(newPhi),
    volatility: newSigma,
  };
};

export interface RatedDuel {
  winner: PlayerRating;
  loser: PlayerRating;
  /** Epoch milliseconds the game finished. */
  at: number;
}

export interface DuelOutcome {
  winner: PlayerRating;
  loser: PlayerRating;
  /** Displayed change, rounded as players will see it. */
  winnerChange: number;
  loserChange: number;
}

const rateAgainst = (
  player: PlayerRating,
  opponent: PlayerRating,
  score: Score,
  at: number,
  config: Glicko2Config
): PlayerRating => {
  // Both players are rated from their pre-game state as of game time: RD grown
  // for the time away and capped at the initial RD. The absence is already in
  // that RD, so no further periods are added.
  const playerAtGame = { ...player, deviation: deviationAt(player, at, config) };
  const opponentAtGame = { ...opponent, deviation: deviationAt(opponent, at, config) };
  const next = ratePeriod(playerAtGame, [{ opponent: opponentAtGame, score }], 0, config);
  return {
    rating: next.rating,
    deviation: clamp(next.deviation, config.minDeviation, config.initialDeviation),
    volatility: Math.min(next.volatility, config.maxVolatility),
    lastRatedAt: at,
    ratedGames: player.ratedGames + 1,
  };
};

const assertValidRating = (player: PlayerRating, role: string) => {
  const valid =
    Number.isFinite(player.rating) &&
    Number.isFinite(player.deviation) &&
    player.deviation > 0 &&
    Number.isFinite(player.volatility) &&
    player.volatility > 0 &&
    (player.lastRatedAt === null || Number.isFinite(player.lastRatedAt));
  if (!valid) throw new RangeError(`Invalid ${role} rating: ${JSON.stringify(player)}`);
};

/**
 * Rate one finished duel. Both players update simultaneously from their
 * pre-game ratings. Throws on a non-finite time or rating, so a bad input can
 * never be stored as a NaN rating.
 */
export const rateDuel = ({ winner, loser, at }: RatedDuel, config?: Partial<Glicko2Config>): DuelOutcome => {
  if (!Number.isFinite(at)) throw new RangeError(`Invalid game time: ${at}`);
  assertValidRating(winner, "winner");
  assertValidRating(loser, "loser");
  const resolved = resolveConfig(config);
  const nextWinner = rateAgainst(winner, loser, 1, at, resolved);
  const nextLoser = rateAgainst(loser, winner, 0, at, resolved);
  return {
    winner: nextWinner,
    loser: nextLoser,
    winnerChange: displayRating(nextWinner) - displayRating(winner),
    loserChange: displayRating(nextLoser) - displayRating(loser),
  };
};

/** What a win or a loss would do to `player` against `opponent`: for "+14 / −11" previews. */
export const previewDuel = (
  player: PlayerRating,
  opponent: PlayerRating,
  at: number,
  config?: Partial<Glicko2Config>
): { ifWin: number; ifLoss: number } => ({
  ifWin: rateDuel({ winner: player, loser: opponent, at }, config).winnerChange,
  ifLoss: rateDuel({ winner: opponent, loser: player, at }, config).loserChange,
});

/** The whole number players see. */
export const displayRating = (player: Pick<PlayerRating, "rating">): number => Math.round(player.rating);

/** "1500?" while provisional, "1532" once settled. */
export const formatRating = (
  player: PlayerRating,
  at: number,
  config?: Partial<Glicko2Config>
): string => `${displayRating(player)}${isProvisional(player, at, config) ? "?" : ""}`;
