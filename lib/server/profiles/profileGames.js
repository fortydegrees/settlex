import { getVictoryPoints } from "@settlehex/game-core";

// Finished games as a public profile shows them. Everything here is derived
// from the archive tables; nothing is stored specially for profiles.

export const PROFILE_OPPONENT_FILTERS = Object.freeze(["all", "people", "bots"]);

export const normalizeOpponentFilter = (value) =>
  PROFILE_OPPONENT_FILTERS.includes(value) ? value : "all";

// The archive keeps gameOver.reason exactly as the engine wrote it.
const ENDINGS = Object.freeze({
  victoryPoints: "points",
  Resignation: "resignation",
  "Disconnect Forfeit": "disconnect",
  "AFK Forfeit": "timeout",
});

const toInt = (value) => {
  if (value == null || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : null;
};

const parseJson = (value) => {
  if (typeof value !== "string") return value ?? null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
};

// The engine's own scoring, over the archived final core, so the number
// matches the result card. Hidden VP cards are public once the game is over.
export const scoreFromArchivedCore = ({ buildings, playerStates, awards }, seatId) => {
  if (seatId == null) return null;
  const core = {
    buildingsByNodeId: parseJson(buildings),
    playerStateById: parseJson(playerStates),
    awards: parseJson(awards),
  };
  if (!core.buildingsByNodeId || !core.playerStateById?.[String(seatId)] || !core.awards) return null;
  try {
    return getVictoryPoints(core, String(seatId));
  } catch {
    return null;
  }
};

// Matches the replay's "Turn N": boardgame.io counts placement turns, normal
// play starts at 1. A game that ended during placement has 0 turns.
export const mainPlayTurns = ({ finalTurn, firstMainTurn }) => {
  const last = toInt(finalTurn);
  const first = toInt(firstMainTurn);
  if (last == null) return null;
  if (first == null) return 0;
  return Math.max(0, last - first + 1);
};

const RESULTS = new Set(["win", "loss"]);

// Only archives that recorded the real play start (summary_json.playStartedAt)
// have a duration; older started_at values include lobby waiting.
export const gameDurationMs = ({ playStartedAt, finishedAt }) => {
  if (!playStartedAt || !finishedAt) return null;
  const duration = new Date(finishedAt).getTime() - new Date(playStartedAt).getTime();
  return Number.isFinite(duration) && duration >= 0 ? duration : null;
};

export const toProfileGame = (row) => {
  const opponentKind = row.opponent_type === "bot" ? "bot" : row.opponent_type === "human" ? "human" : null;
  // People show who they are now (renames follow the account); a deleted
  // account falls back to the name it played under. Bots keep their name.
  // Only claimed accounts have a public profile to link to.
  const usesAccount = opponentKind === "human" && row.opponent_current_username;
  const hasProfile = usesAccount && row.opponent_account_status === "claimed";
  const gameOver = parseJson(row.game_over);
  const scoreInput = {
    buildings: row.final_buildings,
    playerStates: row.final_player_states,
    awards: row.final_awards,
  };

  return {
    archivedMatchId: row.archived_match_id,
    replayId: row.replay_id,
    matchId: row.bgio_match_id,
    finishedAt: new Date(row.finished_at).toISOString(),
    result: RESULTS.has(row.result) ? row.result : null,
    opponent: opponentKind
      ? {
          kind: opponentKind,
          name: usesAccount ? row.opponent_current_username : row.opponent_username_snapshot,
          username: hasProfile ? row.opponent_current_username : null,
          avatarEmoji: usesAccount ? row.opponent_current_emoji : row.opponent_emoji_snapshot ?? null,
          avatarColor: usesAccount ? row.opponent_current_color : row.opponent_color_snapshot ?? null,
        }
      : null,
    score: {
      player: scoreFromArchivedCore(scoreInput, row.player_seat_id),
      opponent: scoreFromArchivedCore(scoreInput, row.opponent_seat_id),
    },
    turns: mainPlayTurns({ finalTurn: row.final_turn, firstMainTurn: row.first_main_turn }),
    durationMs: gameDurationMs({ playStartedAt: row.play_started_at, finishedAt: row.finished_at }),
    ending: ENDINGS[gameOver?.reason] ?? null,
  };
};

// One row per finished game of the account, with the one other seat (1v1).
// `opponentFilter` is "all" | "people" | "bots".
export const buildProfileGamesQuery = ({ accountParam = "$1", limitParam, offsetParam, opponentFilter = "all" }) => {
  const filter =
    opponentFilter === "people"
      ? "AND opp.participant_type = 'human'"
      : opponentFilter === "bots"
      ? "AND opp.participant_type = 'bot'"
      : "";
  return `
    SELECT
      am.id AS archived_match_id,
      am.replay_id,
      am.bgio_match_id,
      am.finished_at,
      am.summary_json ->> 'playStartedAt' AS play_started_at,
      me.seat_id AS player_seat_id,
      me.result,
      opp.seat_id AS opponent_seat_id,
      opp.participant_type AS opponent_type,
      opp.username_snapshot AS opponent_username_snapshot,
      opp.avatar_emoji_snapshot AS opponent_emoji_snapshot,
      opp.avatar_color_snapshot AS opponent_color_snapshot,
      opp_account.current_username AS opponent_current_username,
      opp_account.avatar_emoji AS opponent_current_emoji,
      opp_account.avatar_color AS opponent_current_color,
      opp_account.status AS opponent_account_status,
      replay.final_state_json -> 'G' -> 'core' -> 'buildingsByNodeId' AS final_buildings,
      replay.final_state_json -> 'G' -> 'core' -> 'playerStateById' AS final_player_states,
      replay.final_state_json -> 'G' -> 'core' -> 'awards' AS final_awards,
      replay.final_state_json -> 'G' -> 'core' -> 'gameOver' AS game_over,
      replay.final_state_json -> 'ctx' ->> 'turn' AS final_turn,
      (
        SELECT MIN((entry ->> 'turn')::int)
        FROM jsonb_array_elements(
          CASE WHEN jsonb_typeof(replay.final_state_json -> 'G' -> 'gameLog') = 'array'
            THEN replay.final_state_json -> 'G' -> 'gameLog' ELSE '[]'::jsonb END
        ) AS entry
        WHERE entry ->> 'phase' = 'main' AND (entry ->> 'turn') ~ '^[0-9]+$'
      ) AS first_main_turn
    FROM archived_match_players me
    JOIN archived_matches am ON am.id = me.archived_match_id
    LEFT JOIN archived_match_replays replay ON replay.archived_match_id = am.id
    LEFT JOIN LATERAL (
      SELECT *
      FROM archived_match_players other
      WHERE other.archived_match_id = am.id AND other.seat_id <> me.seat_id
      ORDER BY other.seat_id
      LIMIT 1
    ) opp ON TRUE
    LEFT JOIN accounts opp_account ON opp_account.id = opp.account_id
    WHERE me.account_id = ${accountParam} ${filter}
    ORDER BY am.finished_at DESC, am.id DESC
    LIMIT ${limitParam}${offsetParam ? ` OFFSET ${offsetParam}` : ""}
  `;
};

export const PROFILE_SUMMARY_QUERY = `
  SELECT
    COUNT(*)::int AS total_games,
    COUNT(*) FILTER (WHERE me.result = 'win')::int AS wins,
    COUNT(*) FILTER (WHERE me.result = 'loss')::int AS losses,
    COUNT(*) FILTER (WHERE opp.participant_type = 'human')::int AS people_games,
    COUNT(*) FILTER (WHERE opp.participant_type = 'human' AND me.result = 'win')::int AS people_wins,
    COUNT(*) FILTER (WHERE opp.participant_type = 'bot')::int AS bot_games,
    COUNT(*) FILTER (WHERE opp.participant_type = 'bot' AND me.result = 'win')::int AS bot_wins
  FROM archived_match_players me
  LEFT JOIN LATERAL (
    SELECT participant_type
    FROM archived_match_players other
    WHERE other.archived_match_id = me.archived_match_id AND other.seat_id <> me.seat_id
    ORDER BY other.seat_id
    LIMIT 1
  ) opp ON TRUE
  WHERE me.account_id = $1
`;

const count = (value) => toInt(value) ?? 0;

export const toProfileSummary = (row = {}) => {
  const totalGames = count(row.total_games);
  const wins = count(row.wins);
  return {
    totalGames,
    wins,
    losses: count(row.losses),
    // A whole percentage, or null before the first finished game.
    winRate: totalGames > 0 ? Math.round((wins / totalGames) * 100) : null,
    people: { games: count(row.people_games), wins: count(row.people_wins) },
    bots: { games: count(row.bot_games), wins: count(row.bot_wins) },
  };
};

// Guests have no public profile: only claimed accounts are found.
export const PROFILE_ACCOUNT_QUERY = `
  SELECT id, current_username, avatar_emoji, avatar_color, created_at
  FROM accounts
  WHERE LOWER(current_username) = LOWER($1) AND status = 'claimed'
  LIMIT 1
`;

// Public identity only: no status, email, provider or last-seen time.
export const toPublicAccount = (row) => ({
  id: row.id,
  currentUsername: row.current_username,
  avatarEmoji: row.avatar_emoji,
  avatarColor: row.avatar_color,
  createdAt: new Date(row.created_at).toISOString(),
});
