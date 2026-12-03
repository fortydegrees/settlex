import { describe, expect, it } from "vitest";
import { type PlayerRating, newPlayerRating } from "./glicko2";
import {
  type FinishedGame,
  buildLeaderboard,
  classifyRatedGame,
  replayRatings,
} from "./ratedGames";

const DAY = 24 * 60 * 60 * 1000;
const START = Date.UTC(2026, 11, 1);

const duel = (overrides: Partial<FinishedGame> = {}, winner = "ana", loser = "ben"): FinishedGame => ({
  id: `game-${winner}-${loser}-${overrides.finishedAt ?? START}`,
  finishedAt: START,
  rulesetId: "duel",
  seats: [
    { participantType: "human", accountId: winner, result: "win" },
    { participantType: "human", accountId: loser, result: "loss" },
  ],
  endReason: "victoryPoints",
  finalPhase: "main",
  matchKind: "public",
  ratedOptIn: false,
  customRules: false,
  ...overrides,
});

describe("which games are rated", () => {
  it("rates a finished public human duel", () => {
    expect(classifyRatedGame(duel())).toEqual({ rated: true, winnerAccountId: "ana", loserAccountId: "ben" });
  });

  it.each([
    ["Resignation", "main"],
    ["Disconnect Forfeit", "main"],
    ["AFK Forfeit", "main"],
  ] as const)("counts a %s after the opening as an ordinary result", (endReason, finalPhase) => {
    expect(classifyRatedGame(duel({ endReason, finalPhase })).rated).toBe(true);
  });

  it.each([
    ["Resignation", "preGame"],
    ["Disconnect Forfeit", "placement"],
    ["AFK Forfeit", "placement"],
  ] as const)("treats a %s during %s as an abort", (endReason, finalPhase) => {
    expect(classifyRatedGame(duel({ endReason, finalPhase }))).toEqual({ rated: false, reason: "aborted" });
  });

  it("does not rate bot games", () => {
    const game = duel({
      seats: [
        { participantType: "human", accountId: "ana", result: "win" },
        { participantType: "bot", accountId: null, result: "loss" },
      ],
    });
    expect(classifyRatedGame(game)).toEqual({ rated: false, reason: "bot-opponent" });
  });

  it("does not rate a game an account played against itself", () => {
    expect(classifyRatedGame(duel({}, "ana", "ana"))).toEqual({ rated: false, reason: "same-account" });
  });

  it("does not rate a seat whose account was deleted", () => {
    const game = duel({
      seats: [
        { participantType: "human", accountId: "ana", result: "win" },
        { participantType: "human", accountId: null, result: "loss" },
      ],
    });
    expect(classifyRatedGame(game)).toEqual({ rated: false, reason: "missing-account" });
  });

  it("does not rate other modes", () => {
    expect(classifyRatedGame(duel({ rulesetId: "standard" }))).toEqual({ rated: false, reason: "not-duel" });
  });

  it("does not rate a bot game even if both seats look human", () => {
    expect(classifyRatedGame(duel({ matchKind: "bot_game" }))).toEqual({ rated: false, reason: "bot-opponent" });
  });

  it("does not rate development scenarios", () => {
    expect(classifyRatedGame(duel({ matchKind: "scenario" }))).toEqual({ rated: false, reason: "unrated-kind" });
  });

  it("leaves lobby games, including Play a Friend, unrated unless the creator opts in", () => {
    expect(classifyRatedGame(duel({ matchKind: "lobby" }))).toEqual({ rated: false, reason: "not-opted-in" });
    expect(classifyRatedGame(duel({ matchKind: "lobby", ratedOptIn: true })).rated).toBe(true);
  });

  it("does not rate an opted-in lobby game with custom rules", () => {
    expect(classifyRatedGame(duel({ matchKind: "lobby", ratedOptIn: true, customRules: true }))).toEqual({
      rated: false,
      reason: "custom-rules",
    });
  });

  it("ignores the opt-in outside lobbies", () => {
    expect(classifyRatedGame(duel({ matchKind: "scenario", ratedOptIn: true })).rated).toBe(false);
  });
});

describe("replaying games", () => {
  const games = [
    duel({ finishedAt: START + 2 * DAY }, "ben", "cat"),
    duel({ finishedAt: START }, "ana", "ben"),
    duel({ finishedAt: START + DAY, endReason: "Resignation", finalPhase: "placement" }, "cat", "ana"),
    duel({ finishedAt: START + 3 * DAY }, "ana", "cat"),
  ];

  it("gives the same ratings whatever order the games arrive in", () => {
    const forwards = replayRatings(games);
    const backwards = replayRatings([...games].reverse());
    expect([...backwards.ratings.entries()]).toEqual([...forwards.ratings.entries()]);
    expect(backwards.changes).toEqual(forwards.changes);
  });

  it("records a before-and-after change for both players of each rated game", () => {
    const { changes, unrated } = replayRatings(games);
    expect(changes).toHaveLength(6);
    expect(unrated).toEqual([{ gameId: games[2].id, reason: "aborted" }]);
    const first = changes.slice(0, 2);
    expect(first.map((change) => change.accountId)).toEqual(["ana", "ben"]);
    expect(first[0].before).toEqual(newPlayerRating());
    expect(first[0].change).toBeGreaterThan(0);
    expect(first[1].change).toBeLessThan(0);
  });

  it("chains each player's later games from their previous rating", () => {
    const { changes, ratings } = replayRatings(games);
    const anaChanges = changes.filter((change) => change.accountId === "ana");
    expect(anaChanges[1].before).toEqual(anaChanges[0].after);
    expect(ratings.get("ana")).toEqual(anaChanges.at(-1)?.after);
    expect(ratings.get("ana")?.ratedGames).toBe(2);
  });
});

describe("the leaderboard", () => {
  const settled = (rating: number, lastRatedAt = START): PlayerRating => ({
    rating,
    deviation: 70,
    volatility: 0.06,
    lastRatedAt,
    ratedGames: 20,
  });

  it("lists claimed, settled, recently active players by rating", () => {
    const at = START + DAY;
    const board = buildLeaderboard(
      [
        { accountId: "low", claimed: true, rating: settled(1450) },
        { accountId: "high", claimed: true, rating: settled(1610) },
        { accountId: "guest", claimed: false, rating: settled(1700) },
        { accountId: "new", claimed: true, rating: { ...newPlayerRating(), lastRatedAt: START, ratedGames: 2 } },
        { accountId: "away", claimed: true, rating: settled(1650, START - 45 * DAY) },
      ],
      at
    );
    expect(board.map((entry) => entry.accountId)).toEqual(["high", "low"]);
    expect(board[0]).toEqual({ rank: 1, accountId: "high", rating: 1610, ratedGames: 20 });
  });

  it("shares a rank between equal displayed ratings", () => {
    const board = buildLeaderboard(
      [
        { accountId: "a", claimed: true, rating: settled(1600.2) },
        { accountId: "b", claimed: true, rating: settled(1599.8) },
        { accountId: "c", claimed: true, rating: settled(1500) },
      ],
      START
    );
    expect(board.map((entry) => entry.rank)).toEqual([1, 1, 3]);
  });

  it("is empty when nobody qualifies yet", () => {
    expect(buildLeaderboard([], START)).toEqual([]);
  });
});
