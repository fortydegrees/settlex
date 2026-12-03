/**
 * Which finished games count for rating, replaying them in order (backfill),
 * and who belongs on the leaderboard. A proposal, not wired into anything:
 * see docs/proposals/rating-system.md.
 */

import {
  GLICKO2_DEFAULTS,
  type Glicko2Config,
  type PlayerRating,
  displayRating,
  isProvisional,
  newPlayerRating,
  rateDuel,
} from "./glicko2";

/** How the game ended; mirrors GAME_OVER_REASONS in lib/game-runtime/moves/gameOver.js. */
export type EndReason = "victoryPoints" | "Resignation" | "Disconnect Forfeit" | "AFK Forfeit";

/** boardgame.io phase the game ended in. */
export type FinalPhase = "preGame" | "placement" | "main";

/**
 * How the match was created. Not archived today, so a backfill passes
 * "unknown"; a future `match_kind` archive column would supply the rest.
 */
export type MatchKind = "public" | "friend_challenge" | "bot_game" | "scenario" | "unknown";

export interface FinishedGameSeat {
  participantType: "human" | "bot";
  accountId: string | null;
  result: "win" | "loss" | null;
}

/** One archived game, in the shape an adapter over archived_matches would produce. */
export interface FinishedGame {
  id: string;
  /** Epoch milliseconds. */
  finishedAt: number;
  rulesetId: string | null;
  seats: readonly FinishedGameSeat[];
  /** Null for older archives; treated as a normal finish. */
  endReason: EndReason | null;
  /** Null when unknown; treated as the main phase. */
  finalPhase: FinalPhase | null;
  matchKind: MatchKind;
}

export interface RatingPolicy {
  /** Match kinds that count. "unknown" covers archives from before match kinds were stored. */
  ratedMatchKinds: ReadonlySet<MatchKind>;
}

/**
 * The memo's recommendation: public matchmaking only, with archives of unknown
 * kind included so existing human duels can be backfilled. Bot games never
 * reach this check: a bot seat makes the game unrated on its own.
 */
export const DEFAULT_RATING_POLICY: Readonly<RatingPolicy> = Object.freeze({
  ratedMatchKinds: new Set<MatchKind>(["public", "unknown"]),
});

export type UnratedReason =
  | "not-duel"
  | "bot-opponent"
  | "missing-account"
  | "same-account"
  | "no-winner"
  | "aborted"
  | "unrated-kind";

export type RatedGameClassification =
  | { rated: true; winnerAccountId: string; loserAccountId: string }
  | { rated: false; reason: UnratedReason };

const ABORTABLE_PHASES: ReadonlySet<FinalPhase> = new Set(["preGame", "placement"]);

export const classifyRatedGame = (
  game: FinishedGame,
  policy: RatingPolicy = DEFAULT_RATING_POLICY
): RatedGameClassification => {
  if (game.rulesetId !== "duel" || game.seats.length !== 2) {
    return { rated: false, reason: "not-duel" };
  }
  if (game.seats.some((seat) => seat.participantType !== "human")) {
    return { rated: false, reason: "bot-opponent" };
  }
  if (game.seats.some((seat) => !seat.accountId)) {
    return { rated: false, reason: "missing-account" };
  }
  if (game.seats[0].accountId === game.seats[1].accountId) {
    return { rated: false, reason: "same-account" };
  }
  const winner = game.seats.find((seat) => seat.result === "win");
  const loser = game.seats.find((seat) => seat.result === "loss");
  if (!winner || !loser) {
    return { rated: false, reason: "no-winner" };
  }
  // Leaving before anyone has placed an opening settlement is an abort, not a loss.
  const endedEarly = game.finalPhase != null && ABORTABLE_PHASES.has(game.finalPhase);
  const endedByForfeit = game.endReason != null && game.endReason !== "victoryPoints";
  if (endedEarly && endedByForfeit) {
    return { rated: false, reason: "aborted" };
  }
  if (!policy.ratedMatchKinds.has(game.matchKind)) {
    return { rated: false, reason: "unrated-kind" };
  }
  return {
    rated: true,
    winnerAccountId: winner.accountId as string,
    loserAccountId: loser.accountId as string,
  };
};

/** One player's side of one rated game: what a `rating_changes` row would hold. */
export interface RatingChange {
  gameId: string;
  accountId: string;
  at: number;
  before: PlayerRating;
  after: PlayerRating;
  /** Displayed change, as on the result card. */
  change: number;
}

export interface ReplayResult {
  ratings: Map<string, PlayerRating>;
  changes: RatingChange[];
  unrated: { gameId: string; reason: UnratedReason }[];
}

/**
 * Replay finished games in order to build ratings from scratch: the backfill.
 * Games are sorted by finish time, then id, so input order never matters.
 */
export const replayRatings = (
  games: readonly FinishedGame[],
  {
    policy = DEFAULT_RATING_POLICY,
    config,
  }: { policy?: RatingPolicy; config?: Partial<Glicko2Config> } = {}
): ReplayResult => {
  const ordered = [...games].sort((a, b) => a.finishedAt - b.finishedAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const ratings = new Map<string, PlayerRating>();
  const changes: RatingChange[] = [];
  const unrated: ReplayResult["unrated"] = [];
  const current = (accountId: string) => ratings.get(accountId) ?? newPlayerRating(config);

  for (const game of ordered) {
    const classification = classifyRatedGame(game, policy);
    if (!classification.rated) {
      unrated.push({ gameId: game.id, reason: classification.reason });
      continue;
    }
    const { winnerAccountId, loserAccountId } = classification;
    const winnerBefore = current(winnerAccountId);
    const loserBefore = current(loserAccountId);
    const outcome = rateDuel({ winner: winnerBefore, loser: loserBefore, at: game.finishedAt }, config);
    ratings.set(winnerAccountId, outcome.winner);
    ratings.set(loserAccountId, outcome.loser);
    changes.push(
      { gameId: game.id, accountId: winnerAccountId, at: game.finishedAt, before: winnerBefore, after: outcome.winner, change: outcome.winnerChange },
      { gameId: game.id, accountId: loserAccountId, at: game.finishedAt, before: loserBefore, after: outcome.loser, change: outcome.loserChange }
    );
  }
  return { ratings, changes, unrated };
};

export interface LeaderboardCandidate {
  accountId: string;
  claimed: boolean;
  rating: PlayerRating;
}

export interface LeaderboardEntry {
  rank: number;
  accountId: string;
  rating: number;
  ratedGames: number;
}

export interface LeaderboardOptions {
  /** A player must have a rated game this recently to be listed. */
  activeWithinMs?: number;
  config?: Partial<Glicko2Config>;
}

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

/** Leaderboard eligibility and ranking: claimed, settled, recently active. Ties share a rank. */
export const buildLeaderboard = (
  candidates: readonly LeaderboardCandidate[],
  at: number,
  { activeWithinMs = THIRTY_DAYS_MS, config }: LeaderboardOptions = {}
): LeaderboardEntry[] => {
  const eligible = candidates.filter(
    ({ claimed, rating }) =>
      claimed &&
      rating.lastRatedAt != null &&
      at - rating.lastRatedAt <= activeWithinMs &&
      !isProvisional(rating, at, config ?? GLICKO2_DEFAULTS)
  );
  const sorted = eligible
    .map(({ accountId, rating }) => ({ accountId, rating: displayRating(rating), ratedGames: rating.ratedGames }))
    .sort((a, b) => b.rating - a.rating || (a.accountId < b.accountId ? -1 : a.accountId > b.accountId ? 1 : 0));

  let previous: number | null = null;
  let rank = 0;
  return sorted.map((entry, index) => {
    if (entry.rating !== previous) {
      rank = index + 1;
      previous = entry.rating;
    }
    return { rank, ...entry };
  });
};
