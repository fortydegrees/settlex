import { mainPlayTurns, scoreFromArchivedCore } from "./archivedGameFacts.js";

export { mainPlayTurns, scoreFromArchivedCore };

// Finished games as a public profile shows them, from the archive tables.
// Newer archives carry summary_json.gameFacts; older ones are read from the
// replay's final state, for the rows of one page only.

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

const RESULTS = new Set(["win", "loss"]);

// Only archives that recorded the real play start (summary_json.playStartedAt)
// have a duration; older started_at values include lobby waiting.
export const gameDurationMs = ({ playStartedAt, finishedAt }) => {
  if (!playStartedAt || !finishedAt) return null;
  const duration = new Date(finishedAt).getTime() - new Date(playStartedAt).getTime();
  return Number.isFinite(duration) && duration >= 0 ? duration : null;
};

// A game's score, turns and ending: from the facts written at archive time,
// or, for an older archive, from the final-state fields the query read.
const gameOutcome = (row) => {
  const facts = parseJson(row.game_facts);
  if (facts && typeof facts === "object" && facts.version === 1) {
    return {
      stage: facts.stage ?? null,
      score: {
        player: toInt(facts.scores?.[row.player_seat_id]),
        opponent: toInt(facts.scores?.[row.opponent_seat_id]),
      },
      turns: toInt(facts.turns),
      endReason: facts.endReason ?? null,
    };
  }
  const scoreInput = {
    buildings: row.final_buildings,
    playerStates: row.final_player_states,
    awards: row.final_awards,
  };
  return {
    stage: row.final_phase ?? null,
    score: {
      player: scoreFromArchivedCore(scoreInput, row.player_seat_id),
      opponent: scoreFromArchivedCore(scoreInput, row.opponent_seat_id),
    },
    turns: mainPlayTurns({ finalTurn: row.final_turn, firstMainTurn: row.first_main_turn }),
    endReason: parseJson(row.game_over)?.reason ?? null,
  };
};

export const toProfileGame = (row) => {
  const opponentKind = row.opponent_type === "bot" ? "bot" : row.opponent_type === "human" ? "human" : null;
  // People show who they are now (renames follow the account); a deleted
  // account falls back to the name it played under. Bots keep their name.
  // Only claimed accounts have a public profile to link to.
  const usesAccount = opponentKind === "human" && row.opponent_current_username;
  const hasProfile = usesAccount && row.opponent_account_status === "claimed";
  const outcome = gameOutcome(row);
  // A forfeit before both players were ready: no board was played, so there
  // is no score or turn count to show.
  const started = outcome.stage !== "preGame";

  return {
    archivedMatchId: row.archived_match_id,
    replayId: row.replay_id,
    matchId: row.bgio_match_id,
    finishedAt: new Date(row.finished_at).toISOString(),
    result: RESULTS.has(row.result) ? row.result : null,
    ratingChange: row.rating_after == null ? null : Math.round(row.rating_after) - Math.round(row.rating_before),
    aborted: row.unrated_reason === "aborted",
    opponent: opponentKind
      ? {
          kind: opponentKind,
          name: usesAccount ? row.opponent_current_username : row.opponent_username_snapshot,
          username: hasProfile ? row.opponent_current_username : null,
          avatarEmoji: usesAccount ? row.opponent_current_emoji : row.opponent_emoji_snapshot ?? null,
          avatarColor: usesAccount ? row.opponent_current_color : row.opponent_color_snapshot ?? null,
        }
      : null,
    started,
    score: started ? outcome.score : { player: null, opponent: null },
    turns: started ? outcome.turns : null,
    durationMs: gameDurationMs({ playStartedAt: row.play_started_at, finishedAt: row.finished_at }),
    ending: ENDINGS[outcome.endReason] ?? null,
  };
};

// Keyset paging: a cursor is the (finished_at, id) of the last game shown,
// as an opaque base64url string. finished_at keeps Postgres's microseconds.
const CURSOR_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/;
const CURSOR_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const encodeHistoryCursor = ({ finishedAt, id }) =>
  Buffer.from(JSON.stringify([finishedAt, id])).toString("base64url");

// { finishedAt, id }, or null for anything that isn't a cursor we issued.
export const decodeHistoryCursor = (value) => {
  if (typeof value !== "string" || value.length === 0 || value.length > 200) return null;
  try {
    const parsed = JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
    if (!Array.isArray(parsed) || parsed.length !== 2) return null;
    const [finishedAt, id] = parsed;
    if (typeof finishedAt !== "string" || !CURSOR_TIME.test(finishedAt)) return null;
    if (Number.isNaN(Date.parse(finishedAt))) return null;
    if (typeof id !== "string" || !CURSOR_ID.test(id)) return null;
    return { finishedAt, id };
  } catch {
    return null;
  }
};

export const historyCursorOf = (row) =>
  encodeHistoryCursor({ finishedAt: row.cursor_finished_at, id: row.archived_match_id });

// One row per finished game of the account, with the one other seat (1v1),
// newest first. `opponentFilter` is "all" | "people" | "bots"; `afterParams`
// names the cursor's [finishedAt, id] parameters for a later page.
//
// The page is chosen first, from the seat and match rows alone; the opponent
// is looked up for the page's games only, and only an older archive without
// gameFacts reads its replay's final state. OFFSET 0 keeps Postgres from
// flattening that lookup into a join that reads every page row's replay.
export const buildProfileGamesQuery = ({ accountParam = "$1", limitParam, afterParams = null, opponentFilter = "all" }) => {
  const opponentType = opponentFilter === "people" ? "human" : opponentFilter === "bots" ? "bot" : null;
  const filter = opponentType
    ? `AND EXISTS (
        SELECT 1 FROM archived_match_players other
        WHERE other.archived_match_id = me.archived_match_id AND other.seat_id <> me.seat_id
          AND other.participant_type = '${opponentType}'
      )`
    : "";
  const after = afterParams
    ? `AND (am.finished_at, am.id) < (${afterParams[0]}::timestamptz, ${afterParams[1]}::uuid)`
    : "";
  return `
    WITH page AS (
      SELECT
        am.id AS archived_match_id,
        am.replay_id,
        am.bgio_match_id,
        am.finished_at,
        to_char(am.finished_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_finished_at,
        am.summary_json ->> 'playStartedAt' AS play_started_at,
        am.summary_json -> 'gameFacts' AS game_facts,
        am.summary_json ->> 'unratedReason' AS unrated_reason,
        me.seat_id AS player_seat_id,
        me.result
      FROM archived_match_players me
      JOIN archived_matches am ON am.id = me.archived_match_id
      WHERE me.account_id = ${accountParam} ${filter} ${after}
      ORDER BY am.finished_at DESC, am.id DESC
      LIMIT ${limitParam}
    )
    SELECT
      page.*,
      rc.rating_before, rc.rating_after,
      opp.seat_id AS opponent_seat_id,
      opp.participant_type AS opponent_type,
      opp.username_snapshot AS opponent_username_snapshot,
      opp.avatar_emoji_snapshot AS opponent_emoji_snapshot,
      opp.avatar_color_snapshot AS opponent_color_snapshot,
      opp_account.current_username AS opponent_current_username,
      opp_account.avatar_emoji AS opponent_current_emoji,
      opp_account.avatar_color AS opponent_current_color,
      opp_account.status AS opponent_account_status,
      legacy.*
    FROM page
    LEFT JOIN rating_changes rc ON rc.archived_match_id = page.archived_match_id AND rc.seat_id = page.player_seat_id
    LEFT JOIN LATERAL (
      SELECT *
      FROM archived_match_players other
      WHERE other.archived_match_id = page.archived_match_id AND other.seat_id <> page.player_seat_id
      ORDER BY other.seat_id
      LIMIT 1
    ) opp ON TRUE
    LEFT JOIN accounts opp_account ON opp_account.id = opp.account_id
    LEFT JOIN LATERAL (
      SELECT
        replay.final_state_json -> 'G' -> 'core' -> 'buildingsByNodeId' AS final_buildings,
        replay.final_state_json -> 'G' -> 'core' -> 'playerStateById' AS final_player_states,
        replay.final_state_json -> 'G' -> 'core' -> 'awards' AS final_awards,
        replay.final_state_json -> 'G' -> 'core' -> 'gameOver' AS game_over,
        replay.final_state_json -> 'ctx' ->> 'turn' AS final_turn,
        replay.final_state_json -> 'ctx' ->> 'phase' AS final_phase,
        (
          SELECT MIN((entry ->> 'turn')::int)
          FROM jsonb_array_elements(
            CASE WHEN jsonb_typeof(replay.final_state_json -> 'G' -> 'gameLog') = 'array'
              THEN replay.final_state_json -> 'G' -> 'gameLog' ELSE '[]'::jsonb END
          ) AS entry
          WHERE entry ->> 'phase' = 'main' AND (entry ->> 'turn') ~ '^[0-9]+$'
        ) AS first_main_turn
      FROM archived_match_replays replay
      WHERE replay.archived_match_id = page.archived_match_id AND page.game_facts IS NULL
      OFFSET 0
    ) legacy ON TRUE
    ORDER BY page.finished_at DESC, page.archived_match_id DESC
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
    COUNT(*) FILTER (WHERE opp.participant_type = 'bot' AND me.result = 'win')::int AS bot_wins,
    COUNT(*) FILTER (WHERE opp.participant_type = 'bot' AND me.result = 'loss')::int AS bot_losses,
    COUNT(*) FILTER (WHERE rc.id IS NOT NULL AND me.result = 'win')::int AS rated_wins,
    COUNT(*) FILTER (WHERE rc.id IS NOT NULL AND me.result = 'loss')::int AS rated_losses,
    COUNT(*) FILTER (WHERE am.match_kind = 'lobby' AND opp.participant_type = 'human' AND me.result = 'win')::int AS lobby_wins,
    COUNT(*) FILTER (WHERE am.match_kind = 'lobby' AND opp.participant_type = 'human' AND me.result = 'loss')::int AS lobby_losses
  FROM archived_match_players me
  JOIN archived_matches am ON am.id = me.archived_match_id
  LEFT JOIN rating_changes rc ON rc.archived_match_id = me.archived_match_id AND rc.seat_id = me.seat_id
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
  const losses = count(row.losses);
  const decided = wins + losses;
  return {
    totalGames,
    wins,
    losses,
    // A whole percentage of the games someone won, or null before the first.
    // A game that ended with no winner counts as played, not as a loss.
    winRate: decided > 0 ? Math.round((wins / decided) * 100) : null,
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

// A name nobody holds now, used before by the account that most recently
// gave it up. The caller redirects only if that account is claimed.
export const PROFILE_PREVIOUS_NAME_QUERY = `
  SELECT a.id, a.current_username, a.avatar_emoji, a.avatar_color, a.created_at, a.status
  FROM username_history h
  JOIN accounts a ON a.id = h.account_id
  WHERE LOWER(h.username) = LOWER($1)
    AND h.ended_at IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM accounts c WHERE LOWER(c.current_username) = LOWER($1))
  ORDER BY h.ended_at DESC
  LIMIT 1
`;

// The claimed account a profile URL names: by its current name, or by a
// name it gave up that nobody has taken since. Null otherwise. Callers
// compare currentUsername with the URL to redirect old names and casing.
export const findProfileAccount = async (pool, username) => {
  const current = await pool.query(PROFILE_ACCOUNT_QUERY, [username]);
  if (current.rows.length > 0) return current.rows[0];
  const previous = await pool.query(PROFILE_PREVIOUS_NAME_QUERY, [username]);
  const row = previous.rows[0];
  return row && row.status === "claimed" ? row : null;
};

// Public identity only: no status, email, provider or last-seen time.
export const toPublicAccount = (row) => ({
  id: row.id,
  currentUsername: row.current_username,
  avatarEmoji: row.avatar_emoji,
  avatarColor: row.avatar_color,
  createdAt: new Date(row.created_at).toISOString(),
});
