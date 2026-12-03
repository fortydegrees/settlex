/**
 * Which finished games count for rating, replaying them in order (recompute),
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
 * How the match was created: the proposed `match_kind` archive column.
 * "lobby" is a custom game, including Play a Friend, which now opens a
 * private lobby.
 */
export type MatchKind = "public" | "lobby" | "bot_game" | "scenario";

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
  /** Null when not recorded; treated as a normal finish. */
  endReason: EndReason | null;
  /** Null when unknown; treated as the main phase. */
  finalPhase: FinalPhase | null;
  matchKind: MatchKind;
  /** The lobby creator turned Rated on. Ignored for other kinds. */
  ratedOptIn: boolean;
  /** Any lobby rule differs from the standard duel (points, dice, discard limit...). */
  customRules: boolean;
}

export type UnratedReason =
  | "not-duel"
  | "bot-opponent"
  | "missing-account"
  | "same-account"
  | "no-winner"
  | "aborted"
  | "unrated-kind"
  | "not-opted-in"
  | "custom-rules";

export type RatedGameClassification =
  | { rated: true; winnerAccountId: string; loserAccountId: string }
  | { rated: false; reason: UnratedReason };

const ABORTABLE_PHASES: ReadonlySet<FinalPhase> = new Set(["preGame", "placement"]);

/**
 * David's decisions (3 December 2026): public matchmaking is rated; a lobby
 * game is rated only when its creator opts in and keeps the standard duel
 * rules; bot games and development scenarios never are.
 */
export const classifyRatedGame = (game: FinishedGame): RatedGameClassification => {
  if (game.rulesetId !== "duel" || game.seats.length !== 2) {
    return { rated: false, reason: "not-duel" };
  }
  if (game.matchKind === "bot_game" || game.seats.some((seat) => seat.participantType !== "human")) {
    return { rated: false, reason: "bot-opponent" };
  }
  if (game.matchKind === "scenario") {
    return { rated: false, reason: "unrated-kind" };
  }
  if (game.matchKind === "lobby" && !game.ratedOptIn) {
    return { rated: false, reason: "not-opted-in" };
  }
  if (game.customRules) {
    return { rated: false, reason: "custom-rules" };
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
 * Replay finished games in order to rebuild ratings from scratch. Ratings
 * start fresh at launch, so this is for recomputing after a parameter change
 * and for tuning against real results, not for backfilling old archives.
 * Games are sorted by finish time, then id, so input order never matters.
 */
export const replayRatings = (
  games: readonly FinishedGame[],
  { config }: { config?: Partial<Glicko2Config> } = {}
): ReplayResult => {
  const ordered = [...games].sort((a, b) => a.finishedAt - b.finishedAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const ratings = new Map<string, PlayerRating>();
  const changes: RatingChange[] = [];
  const unrated: ReplayResult["unrated"] = [];
  const current = (accountId: string) => ratings.get(accountId) ?? newPlayerRating(config);

  for (const game of ordered) {
    const classification = classifyRatedGame(game);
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
