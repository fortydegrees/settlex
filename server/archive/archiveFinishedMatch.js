import { randomUUID } from "node:crypto";
import { getPool } from "../../lib/server/db/getPool.js";
import { convertNotation as defaultConvertNotation, normalizeNotationOutcome } from "./notation/convertNotation.js";
import { archivedGameFacts } from "../../lib/server/profiles/archivedGameFacts.js";

const toJsonbParam = (value) => {
  if (value == null) {
    return null;
  }

  if (typeof value === "string") {
    try {
      JSON.parse(value);
      return value;
    } catch (error) {
      return JSON.stringify(value);
    }
  }

  return JSON.stringify(value);
};

const toParticipantRows = (metadataPlayers, winnerSeatId) => {
  const players = Array.isArray(metadataPlayers)
    ? metadataPlayers
    : Object.values(metadataPlayers ?? {});

  return players
    .filter(Boolean)
    .map((player) => {
      const participantType =
        player?.data?.participantType ??
        (player?.data?.isBot ? "bot" : "human");
      const seatId = String(player?.id ?? "");
      const avatarSnapshot = player?.data?.avatarSnapshot ?? {};

      return {
        seatId,
        participantType,
        accountId:
          participantType === "human" ? player?.data?.accountId ?? null : null,
        botKey: participantType === "bot" ? player?.data?.botKey ?? player?.data?.bot ?? null : null,
        usernameSnapshot:
          player?.data?.usernameSnapshot ??
          player?.name ??
          `Player ${seatId}`,
        avatarEmojiSnapshot:
          avatarSnapshot.emoji ?? player?.data?.emoji ?? null,
        avatarColorSnapshot:
          avatarSnapshot.color ?? player?.data?.color ?? null,
        result:
          winnerSeatId == null
            ? null
            : seatId === String(winnerSeatId)
            ? "win"
            : "loss",
      };
    });
};

async function resolveParticipantAccounts(client, participants) {
  const ids = [...new Set(participants.map(({ accountId }) => accountId).filter(Boolean))];
  if (!ids.length) return;

  const { rows } = await client.query(
    "SELECT id FROM accounts WHERE id = ANY($1::text[]) ORDER BY id FOR KEY SHARE",
    [ids]
  );
  const accounts = new Map(rows.map(({ id }) => [id, id]));
  const missing = ids.filter((id) => !accounts.has(id));
  if (missing.length) {
    // A concurrent claim can move the account key while the first query waits.
    // This query sees the alias committed by the same profile transfer.
    const { rows: aliases } = await client.query(
      `SELECT c.guest_account_id, a.id FROM claimed_guest_accounts c
       JOIN accounts a ON a.id = c.account_id WHERE c.guest_account_id = ANY($1::text[])
       ORDER BY a.id FOR KEY SHARE OF a`,
      [missing]
    );
    for (const { guest_account_id, id } of aliases) accounts.set(guest_account_id, id);
  }
  for (const participant of participants) {
    participant.accountId = accounts.get(participant.accountId) ?? null;
  }
}

const toIsoTime = (value) => {
  if (value == null) return null;
  const time = new Date(value);
  return Number.isFinite(time.getTime()) ? time.toISOString() : null;
};

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const archiveFinishedMatch = async ({
  pool = getPool(),
  serverDb,
  matchID,
  playStartedAt = null,
  chatMessages = [],
  maxTerminalFetchRetries = 20,
  terminalFetchRetryDelayMs = 25,
  convertNotation = defaultConvertNotation,
} = {}) => {
  if (!serverDb?.fetch) {
    throw new Error("A live boardgame.io DB is required to archive finished matches");
  }

  if (!matchID) {
    throw new Error("matchID is required");
  }

  const fetchLiveRecord = () =>
    serverDb.fetch(matchID, {
      metadata: true,
      initialState: true,
      state: true,
      log: true,
    });

  // The archive is triggered from the Master's sendAll, which runs BEFORE the
  // terminal state/log are persisted (with sync storage the first fetch here
  // deterministically reads the previous move's state). Retry until the
  // persisted state is terminal so we archive the winning move too.
  let liveRecord = await fetchLiveRecord();
  for (
    let attempt = 0;
    attempt < maxTerminalFetchRetries && !liveRecord?.state?.ctx?.gameover;
    attempt += 1
  ) {
    await delay(terminalFetchRetryDelayMs);
    liveRecord = await fetchLiveRecord();
  }

  if (!liveRecord?.metadata || !liveRecord?.state) {
    throw new Error(`Match ${matchID} is missing live metadata/state`);
  }

  if (!liveRecord.state?.ctx?.gameover) {
    throw new Error(
      `Match ${matchID} state is not terminal yet; archive will retry on the next publish`
    );
  }

  const initialGameState = liveRecord.initialState?.G ?? {};
  const resolvedRulesetId =
    initialGameState.rulesetId ?? liveRecord.metadata.setupData?.rulesetId ?? null;
  const resolvedBoardSourceId = initialGameState.boardSourceId ?? null;
  const resolvedBoardConfigId =
    initialGameState.boardConfigId ??
    liveRecord.metadata.setupData?.boardConfigId ??
    null;
  const resolvedBoardProvenance = initialGameState.boardProvenance ?? null;
  const metadataPlayers = liveRecord.metadata.players ?? {};
  // Forfeits and the game-level endIf both produce { winnerId }; older
  // states may carry { winner }.
  const gameover = liveRecord.state?.ctx?.gameover;
  const winnerSeatId = gameover?.winnerId ?? gameover?.winner ?? null;
  const participantRows = toParticipantRows(metadataPlayers, winnerSeatId);
  const winnerParticipant =
    winnerSeatId == null
      ? null
      : participantRows.find((participant) => participant.seatId === String(winnerSeatId)) ?? null;
  let notation;
  try {
    notation = normalizeNotationOutcome(await convertNotation({
      initialState: liveRecord.initialState ?? null,
      log: liveRecord.log ?? null,
      finalState: liveRecord.state,
    }));
  } catch {
    notation = { status: "unavailable", errorCode: "worker-error" };
  }
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const existingArchive = await client.query(
      "SELECT id FROM archived_matches WHERE bgio_match_id = $1 LIMIT 1",
      [matchID]
    );

    if (existingArchive.rows.length > 0) {
      await client.query("COMMIT");
      return {
        archived: false,
        archivedMatchId: existingArchive.rows[0].id,
      };
    }

    await resolveParticipantAccounts(client, participantRows);
    const archivedMatchId = randomUUID();
    const replayId = randomUUID();
    // started_at is when play began (both players ready) when the server saw
    // it; otherwise, as before, when the match was created. summary_json only
    // carries playStartedAt when it is the real play start.
    const playStart = toIsoTime(playStartedAt);
    const startedAt = playStart ?? (liveRecord.metadata.createdAt
      ? new Date(liveRecord.metadata.createdAt).toISOString()
      : null);
    const finishedAt = liveRecord.metadata.updatedAt
      ? new Date(liveRecord.metadata.updatedAt).toISOString()
      : new Date().toISOString();
    // gameFacts (score, turns, how it ended) lets profile history pages list
    // games without reading final_state_json.
    const summaryJson = {
      matchID,
      finished: true,
      ...(playStart ? { playStartedAt: playStart } : {}),
      gameFacts: archivedGameFacts(liveRecord.state),
    };

    await client.query(
      `
        INSERT INTO archived_matches (
          id,
          bgio_match_id,
          replay_id,
          game_name,
          ruleset_id,
          board_source_id,
          board_config_id,
          board_provenance_json,
          started_at,
          finished_at,
          winner_account_id,
          winner_seat_id,
          player_count,
          summary_json
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
      `,
      [
        archivedMatchId,
        matchID,
        replayId,
        liveRecord.metadata.gameName ?? "catan",
        resolvedRulesetId,
        resolvedBoardSourceId,
        resolvedBoardConfigId,
        toJsonbParam(resolvedBoardProvenance),
        startedAt,
        finishedAt,
        winnerParticipant?.accountId ?? null,
        winnerSeatId == null ? null : String(winnerSeatId),
        participantRows.length,
        toJsonbParam(summaryJson),
      ]
    );

    for (const participant of participantRows) {
      await client.query(
        `
          INSERT INTO archived_match_players (
            archived_match_id,
            seat_id,
            participant_type,
            account_id,
            bot_key,
            username_snapshot,
            avatar_emoji_snapshot,
            avatar_color_snapshot,
            result
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        `,
        [
          archivedMatchId,
          participant.seatId,
          participant.participantType,
          participant.accountId,
          participant.botKey,
          participant.usernameSnapshot,
          participant.avatarEmojiSnapshot,
          participant.avatarColorSnapshot,
          participant.result,
        ]
      );
    }

    await client.query(
      `
        INSERT INTO archived_match_replays (
          archived_match_id,
          initial_state_json,
          log_json,
          final_state_json,
          summary_json,
          notation_json,
          notation_status,
          notation_error_code
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      `,
      [
        archivedMatchId,
        toJsonbParam(liveRecord.initialState ?? null),
        toJsonbParam(liveRecord.log ?? []),
        toJsonbParam(liveRecord.state),
        toJsonbParam(summaryJson),
        notation.status === "ready" ? notation.serializedRecord : null,
        notation.status,
        notation.status === "unavailable" ? notation.errorCode : null,
      ]
    );

    for (const chatMessage of chatMessages) {
      await client.query(
        `
          INSERT INTO archived_match_chat_messages (
            archived_match_id,
            message_seq,
            actor_id,
            message_text,
            created_at
          )
          VALUES ($1, $2, $3, $4, $5)
        `,
        [
          archivedMatchId,
          chatMessage.seq,
          chatMessage.actorId,
          chatMessage.messageText,
          chatMessage.createdAt,
        ]
      );
    }

    await client.query("COMMIT");

    return {
      archived: true,
      archivedMatchId,
      replayId,
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};
