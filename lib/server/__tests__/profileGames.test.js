import { describe, expect, it } from "vitest";
import { archivedGameFacts } from "../profiles/archivedGameFacts.js";
import {
  decodeHistoryCursor,
  encodeHistoryCursor,
  gameDurationMs,
  mainPlayTurns,
  normalizeOpponentFilter,
  toProfileGame,
  toProfileSummary,
  toPublicAccount,
} from "../profiles/profileGames.js";

const finalCore = {
  buildingsByNodeId: {
    a: { ownerId: "0", type: "city" },
    b: { ownerId: "0", type: "settlement" },
    c: { ownerId: "1", type: "settlement" },
    d: { ownerId: "1", type: "settlement" },
  },
  playerStateById: {
    "0": { devCards: ["victoryPoint", "knight"] },
    "1": { devCards: [] },
  },
  awards: { longestRoadOwnerId: "0", largestArmyOwnerId: "1" },
};

const row = (overrides = {}) => ({
  archived_match_id: "arch_1",
  replay_id: "rpl_1",
  bgio_match_id: "match_1",
  finished_at: "2026-12-02T18:00:00.000Z",
  player_seat_id: "0",
  result: "win",
  opponent_seat_id: "1",
  opponent_type: "human",
  opponent_username_snapshot: "OldName",
  opponent_emoji_snapshot: "🐢",
  opponent_color_snapshot: "green",
  opponent_current_username: "Juniper",
  opponent_current_emoji: "🦉",
  opponent_current_color: "sky",
  opponent_account_status: "claimed",
  final_buildings: finalCore.buildingsByNodeId,
  final_player_states: finalCore.playerStateById,
  final_awards: finalCore.awards,
  game_over: { winnerId: "0", reason: "victoryPoints" },
  final_turn: "40",
  first_main_turn: 5,
  play_started_at: "2026-12-02T17:26:00.000Z",
  ...overrides,
});

describe("profile avatars", () => {
  it.each([
    ["Guest 5806", "👤", "😀"],
    ["Guest 123456", "👤", "😀"],
    ["Guest 5806", "🦊", "🦊"],
    ["Juniper", "👤", "👤"],
  ])("shows %s with their current avatar in both profile and history (%s)", (name, emoji, expected) => {
    const profile = toPublicAccount({ current_username: name, avatar_emoji: emoji, created_at: 0 });
    const game = toProfileGame(row({ opponent_current_username: name, opponent_current_emoji: emoji }));
    expect(profile.avatarEmoji).toBe(expected);
    expect(game.opponent.avatarEmoji).toBe(expected);
  });
});

describe("toProfileGame", () => {
  it("scores both seats with the engine's victory points, the profile's player first", () => {
    // Seat 0: city 2 + settlement 1 + VP card 1 + longest road 2 = 6.
    // Seat 1: two settlements 2 + largest army 2 = 4.
    expect(toProfileGame(row()).score).toEqual({ player: 6, opponent: 4 });
    expect(toProfileGame(row({ player_seat_id: "1", opponent_seat_id: "0" })).score)
      .toEqual({ player: 4, opponent: 6 });
  });

  it("accepts JSON columns returned as text", () => {
    const game = toProfileGame(row({
      final_buildings: JSON.stringify(finalCore.buildingsByNodeId),
      final_player_states: JSON.stringify(finalCore.playerStateById),
      final_awards: JSON.stringify(finalCore.awards),
      game_over: JSON.stringify({ winnerId: "0", reason: "Resignation" }),
    }));
    expect(game.score).toEqual({ player: 6, opponent: 4 });
    expect(game.ending).toBe("resignation");
  });

  it("leaves the score unknown when the archived final state is missing", () => {
    const game = toProfileGame(row({ final_buildings: null, final_player_states: null, final_awards: null }));
    expect(game.score).toEqual({ player: null, opponent: null });
  });

  it("names people by their current username and bots by their archived name", () => {
    expect(toProfileGame(row()).opponent).toEqual({
      kind: "human", name: "Juniper", username: "Juniper", avatarEmoji: "🦉", avatarColor: "sky",
    });
    // Guest and claimed accounts both have a public player page.
    expect(toProfileGame(row({ opponent_account_status: "guest" })).opponent).toMatchObject({
      name: "Juniper", username: "Juniper",
    });
    expect(toProfileGame(row({
      opponent_current_username: null, opponent_current_emoji: null, opponent_current_color: null,
    })).opponent).toEqual({
      kind: "human", name: "OldName", username: null, avatarEmoji: "🐢", avatarColor: "green",
    });
    expect(toProfileGame(row({
      opponent_type: "bot", opponent_username_snapshot: "Harbour",
      opponent_emoji_snapshot: null, opponent_color_snapshot: null,
    })).opponent).toEqual({
      kind: "bot", name: "Harbour", username: null, avatarEmoji: null, avatarColor: null,
    });
  });

  it("maps every engine ending and drops unknown results", () => {
    const ending = (reason) => toProfileGame(row({ game_over: { winnerId: "0", reason } })).ending;
    expect(ending("victoryPoints")).toBe("points");
    expect(ending("Disconnect Forfeit")).toBe("disconnect");
    expect(ending("AFK Forfeit")).toBe("timeout");
    expect(ending("Something new")).toBeNull();
    expect(toProfileGame(row({ result: null })).result).toBeNull();
    expect(toProfileGame(row({ result: "draw" })).result).toBeNull();
  });
});

describe("games archived with facts", () => {
  const finalState = (overrides = {}) => ({
    ctx: { turn: 40, phase: "main", gameover: { winnerId: "0" } },
    G: {
      core: { ...finalCore, gameOver: { winnerId: "0", reason: "Resignation" } },
      gameLog: [{ phase: "placement", turn: 2 }, { phase: "main", turn: 6 }, { phase: "main", turn: 5 }, { phase: "main", turn: "x" }],
    },
    ...overrides,
  });

  it("reads score, turns and ending from the facts, not the final state", () => {
    const facts = archivedGameFacts(finalState());
    expect(facts).toEqual({ version: 1, stage: "main", turns: 36, endReason: "Resignation", scores: { "0": 6, "1": 4 } });

    // A facts row has no final-state columns: the query skips the replay.
    const game = toProfileGame(row({
      game_facts: JSON.stringify(facts),
      final_buildings: null, final_player_states: null, final_awards: null, game_over: null, final_turn: null, first_main_turn: null,
    }));
    expect(game).toMatchObject({ started: true, score: { player: 6, opponent: 4 }, turns: 36, ending: "resignation" });
    expect(toProfileGame(row({ game_facts: facts, player_seat_id: "1", opponent_seat_id: "0" })).score)
      .toEqual({ player: 4, opponent: 6 });
  });

  it("never throws on a state it can't read", () => {
    expect(archivedGameFacts(null)).toEqual({ version: 1, stage: null, turns: null, endReason: null, scores: {} });
    expect(archivedGameFacts({ ctx: { turn: 3, phase: "placement" }, G: { core: { playerStateById: { "0": {} } } } }))
      .toEqual({ version: 1, stage: "placement", turns: 0, endReason: null, scores: { "0": null } });
  });

  it("shows no score or turns for a forfeit before the game began", () => {
    const preGame = archivedGameFacts(finalState({
      ctx: { turn: 1, phase: "preGame" },
      G: { core: { ...finalCore, gameOver: { winnerId: "1", reason: "Disconnect Forfeit" } }, gameLog: [] },
    }));
    expect(toProfileGame(row({ game_facts: preGame, result: "loss" })))
      .toMatchObject({ started: false, score: { player: null, opponent: null }, turns: null, ending: "disconnect" });
    // Older archives: the same from the final state's phase.
    expect(toProfileGame(row({ final_phase: "preGame", final_turn: "1", first_main_turn: null })))
      .toMatchObject({ started: false, score: { player: null, opponent: null }, turns: null });
  });
});

describe("history cursors", () => {
  const position = { finishedAt: "2026-12-02T18:00:00.123456Z", id: "6f1c2b9e-3a4d-4e5f-8a7b-9c0d1e2f3a4b" };

  it("round-trip the last game's position", () => {
    expect(decodeHistoryCursor(encodeHistoryCursor(position))).toEqual(position);
  });

  it("refuse anything else", () => {
    for (const bad of [
      undefined, "", "%%%", "x".repeat(500),
      Buffer.from("{}").toString("base64url"),
      encodeHistoryCursor({ ...position, finishedAt: "2026-12-02" }),
      encodeHistoryCursor({ ...position, finishedAt: "2026-13-45T99:00:00.000000Z" }),
      encodeHistoryCursor({ ...position, id: "1; DROP TABLE accounts" }),
    ]) {
      expect(decodeHistoryCursor(bad)).toBeNull();
    }
  });
});

describe("game duration", () => {
  it("runs from the recorded play start to the finish", () => {
    expect(toProfileGame(row()).durationMs).toBe(34 * 60 * 1000);
  });

  it("is unknown for archives without a recorded play start", () => {
    expect(toProfileGame(row({ play_started_at: null })).durationMs).toBeNull();
    expect(gameDurationMs({ playStartedAt: "2026-12-02T19:00:00Z", finishedAt: "2026-12-02T18:00:00Z" })).toBeNull();
  });
});

describe("mainPlayTurns", () => {
  it("counts normal-play turns the way the replay labels them", () => {
    expect(mainPlayTurns({ finalTurn: 40, firstMainTurn: 5 })).toBe(36);
    expect(mainPlayTurns({ finalTurn: "5", firstMainTurn: "5" })).toBe(1);
  });

  it("reports 0 for a game that ended during placement and null without a turn", () => {
    expect(mainPlayTurns({ finalTurn: 3, firstMainTurn: null })).toBe(0);
    expect(mainPlayTurns({ finalTurn: null, firstMainTurn: 5 })).toBeNull();
  });
});

describe("toProfileSummary", () => {
  it("derives a rounded win rate and the people/bots split", () => {
    expect(toProfileSummary({
      total_games: 3, wins: 2, losses: 1, people_games: 2, people_wins: 1, bot_games: 1, bot_wins: 1,
    })).toEqual({
      totalGames: 3, wins: 2, losses: 1, winRate: 67,
      people: { games: 2, wins: 1 }, bots: { games: 1, wins: 1 },
    });
  });

  it("leaves games without a winner out of the win rate", () => {
    expect(toProfileSummary({ total_games: 4, wins: 1, losses: 1 })).toMatchObject({ totalGames: 4, winRate: 50 });
    expect(toProfileSummary({ total_games: 2, wins: 0, losses: 0 }).winRate).toBeNull();
  });

  it("has no win rate before the first finished game", () => {
    expect(toProfileSummary({}).winRate).toBeNull();
    expect(toProfileSummary(undefined).totalGames).toBe(0);
  });
});

describe("normalizeOpponentFilter", () => {
  it("only accepts the published filters", () => {
    expect(normalizeOpponentFilter("bots")).toBe("bots");
    expect(normalizeOpponentFilter("people")).toBe("people");
    expect(normalizeOpponentFilter("'; DROP TABLE accounts; --")).toBe("all");
    expect(normalizeOpponentFilter(undefined)).toBe("all");
  });
});
