import { getPool } from "../db/getPool.js";
import { lobbyErrors } from "../../shared/lobbyState.js";
import { LOBBY_EVENTS_CHANNEL } from "./lobbyEvents.js";

const LOBBY_COLUMNS = `
  l.id, l.kicks, l.visibility, l.status, l.closed_reason AS "closedReason",
  l.host_account_id AS "hostAccountId", l.seat_count AS "seatCount",
  l.settings_json AS settings, l.rule_preferences AS "rulePreferences", l.chat_messages AS messages, l.game_match_id AS "gameMatchID",
  l.created_at AS "createdAt", l.started_at AS "startedAt",
  l.starting_at AS "startingAt", l.start_token AS "startToken"`;

const SEAT_COLUMNS = `
  s.lobby_id AS "lobbyId", s.account_id AS "accountId",
  a.current_username AS name, a.avatar_emoji AS emoji,
  s.joined_at AS "joinedAt", s.seen_at AS "seenAt", s.page_presence AS "pagePresence", s.reconnect_until AS "reconnectUntil", s.color, s.ready, s.awaiting_return AS "awaitingReturn",
  s.edit_version AS "editVersion",
  s.game_player_id AS "gamePlayerID", s.game_credentials AS "gameCredentials"`;

const loadSeats = async (db, lobbyIds) => {
  if (lobbyIds.length === 0) return new Map();
  const { rows } = await db.query(
    `SELECT ${SEAT_COLUMNS}
       FROM lobby_seats s
       JOIN accounts a ON a.id = s.account_id
      WHERE s.lobby_id = ANY($1::text[])
      ORDER BY s.joined_at ASC, s.account_id ASC`,
    [lobbyIds]
  );
  const byLobby = new Map(lobbyIds.map((id) => [id, []]));
  for (const { lobbyId, ...seat } of rows) byLobby.get(lobbyId)?.push(seat);
  return byLobby;
};

const upsertSeat = (db, lobbyId, seat) =>
  db.query(
    `INSERT INTO lobby_seats
       (lobby_id, account_id, joined_at, seen_at, color, ready, game_player_id, game_credentials, page_presence, reconnect_until, awaiting_return, edit_version)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
     ON CONFLICT (lobby_id, account_id) DO UPDATE
       SET joined_at = EXCLUDED.joined_at,
           seen_at = EXCLUDED.seen_at,
           reconnect_until = EXCLUDED.reconnect_until,
           awaiting_return = EXCLUDED.awaiting_return,
           color = EXCLUDED.color,
           ready = EXCLUDED.ready,
           edit_version = EXCLUDED.edit_version,
           page_presence = EXCLUDED.page_presence,
           game_player_id = EXCLUDED.game_player_id,
           game_credentials = EXCLUDED.game_credentials`,
    [
      lobbyId,
      seat.accountId,
      seat.joinedAt,
      seat.seenAt,
      seat.color ?? null,
      Boolean(seat.ready),
      seat.gamePlayerID ?? null,
      seat.gameCredentials ?? null,
      JSON.stringify(seat.pagePresence ?? {}),
      seat.reconnectUntil ?? null,
      Boolean(seat.awaitingReturn),
      seat.editVersion ?? 0,
    ]
  );

const writeLobby = async (db, record) => {
  await db.query(
    `UPDATE lobbies
        SET visibility = $2, status = $3, closed_reason = $4, host_account_id = $5,
            settings_json = $6, game_match_id = $7, started_at = $8,
            starting_at = $9, start_token = $10, chat_messages = $11, rule_preferences = $12, kicks = $13, updated_at = NOW()
      WHERE id = $1`,
    [
      record.id,
      record.visibility,
      record.status,
      record.closedReason ?? null,
      record.hostAccountId,
      JSON.stringify(record.settings),
      record.gameMatchID ?? null,
      record.startedAt ?? null,
      record.startingAt ?? null,
      record.startToken ?? null,
      JSON.stringify(record.messages ?? []),
      JSON.stringify(record.rulePreferences ?? null),
      JSON.stringify(record.kicks ?? {}),
    ]
  );
  const keep = record.seats.map((seat) => seat.accountId);
  await db.query(
    `DELETE FROM lobby_seats WHERE lobby_id = $1 AND NOT (account_id = ANY($2::text[]))`,
    [record.id, keep]
  );
  for (const seat of record.seats) await upsertSeat(db, record.id, seat);
};

const sameSeats = (left, right) =>
  left.length === right.length &&
  left.every((seat, index) => {
    const other = right[index];
    return (
      seat.accountId === other.accountId &&
      new Date(seat.joinedAt).getTime() === new Date(other.joinedAt).getTime() &&
      new Date(seat.seenAt).getTime() === new Date(other.seenAt).getTime() &&
      Number(new Date(seat.reconnectUntil ?? 0)) === Number(new Date(other.reconnectUntil ?? 0)) &&
      Boolean(seat.awaitingReturn) === Boolean(other.awaitingReturn) &&
      seat.pagePresence === other.pagePresence &&
      seat.color === other.color &&
      Boolean(seat.ready) === Boolean(other.ready) &&
      (seat.editVersion ?? 0) === (other.editVersion ?? 0) &&
      seat.gamePlayerID === other.gamePlayerID &&
      seat.gameCredentials === other.gameCredentials
    );
  });

export const lobbyRecordChanged = (before, after) =>
  before.visibility !== after.visibility ||
  before.status !== after.status ||
  before.closedReason !== after.closedReason ||
  before.hostAccountId !== after.hostAccountId ||
  JSON.stringify(before.settings) !== JSON.stringify(after.settings) ||
  before.gameMatchID !== after.gameMatchID ||
  (before.startToken ?? null) !== (after.startToken ?? null) ||
  new Date(before.startingAt ?? 0).getTime() !== new Date(after.startingAt ?? 0).getTime() ||
  before.rulePreferences !== after.rulePreferences ||
  before.messages !== after.messages ||
  before.kicks !== after.kicks ||
  !sameSeats(before.seats, after.seats);

// Creation checks and the insert share one connection and one account lock.
const creationQueries = (db) => ({
  async readLobby(lobbyId) {
    const { rows } = await db.query(`SELECT ${LOBBY_COLUMNS} FROM lobbies l WHERE l.id = $1`, [lobbyId]);
    if (rows.length === 0) throw lobbyErrors.notFound();
    const seats = (await loadSeats(db, [lobbyId])).get(lobbyId) ?? [];
    return { ...rows[0], seats };
  },

  async listAccountOpenLobbies(accountId) {
    const { rows } = await db.query(
      `SELECT ${LOBBY_COLUMNS} FROM lobbies l JOIN lobby_seats mine ON mine.lobby_id = l.id
        WHERE mine.account_id = $1 AND l.status = 'open'
        ORDER BY l.created_at DESC, l.id`,
      [accountId]
    );
    const seats = await loadSeats(db, rows.map((row) => row.id));
    return rows.map((row) => ({ ...row, seats: seats.get(row.id) ?? [] }));
  },

  async countRecentLobbies(accountId, since) {
    const { rows } = await db.query(
      "SELECT count(*)::int AS recent FROM lobbies WHERE host_account_id = $1 AND created_at >= $2",
      [accountId, since]
    );
    return rows[0].recent;
  },

  async insertLobby(record) {
    const { rowCount } = await db.query(
      `INSERT INTO lobbies (id, visibility, status, host_account_id, seat_count, settings_json, created_at, rule_preferences)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (id) DO NOTHING`,
      [
        record.id,
        record.visibility,
        record.status,
        record.hostAccountId,
        record.seatCount,
        JSON.stringify(record.settings),
        record.createdAt,
        JSON.stringify(record.rulePreferences ?? null),
      ]
    );
    if (rowCount) {
      for (const seat of record.seats) await upsertSeat(db, record.id, seat);
    }
    return Boolean(rowCount);
  },
});

export const createLobbyStore = ({ pool = getPool() } = {}) => ({
  readLobby: creationQueries(pool).readLobby,
  listAccountOpenLobbies: creationQueries(pool).listAccountOpenLobbies,

  async withCreator(accountId, create) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [`lobby-create:${accountId}`]);
      const value = await create(creationQueries(client));
      await client.query("COMMIT");
      return value;
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  },

  // A finished round stays linked while the room is open. Starting the next
  // round replaces game_match_id, so old results cannot reopen the new game.
  async findRematchRoom(matchID, accountId) {
    const { rows } = await pool.query(
      `SELECT l.id, l.status, l.visibility,
              EXISTS (SELECT 1 FROM archived_matches WHERE bgio_match_id = $1) AS archived
         FROM lobbies l JOIN lobby_seats s ON s.lobby_id = l.id
        WHERE l.game_match_id = $1 AND s.account_id = $2`,
      [matchID, accountId]
    );
    return rows[0] ?? null;
  },

  // Runs `change` with the lobby row locked. `change(record)` returns
  // { record, value }: the record to keep (written only if it changed, which
  // also tells open lobby pages) and the value to hand back. Throwing rolls
  // everything back.
  async withLobby(lobbyId, change) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const { rows } = await client.query(
        `SELECT ${LOBBY_COLUMNS} FROM lobbies l WHERE l.id = $1 FOR UPDATE`,
        [lobbyId]
      );
      if (rows.length === 0) throw lobbyErrors.notFound();
      const seats = (await loadSeats(client, [lobbyId])).get(lobbyId) ?? [];
      const before = { ...rows[0], seats };
      const { record: after = before, value } = await change(before);
      if (lobbyRecordChanged(before, after)) {
        await writeLobby(client, after);
        // Delivered on COMMIT, so open lobby pages refresh only for real writes.
        await client.query("SELECT pg_notify($1, $2)", [LOBBY_EVENTS_CHANNEL, lobbyId]);
      }
      await client.query("COMMIT");
      return value;
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  },

  // Open public lobbies someone is still in with a seat free, newest first.
  // Stale seats are left out in the query, so the limit counts only real ones.
  async listOpenPublicLobbies({ seenSince, limit = 50 }) {
    const { rows } = await pool.query(
      `SELECT ${LOBBY_COLUMNS}
         FROM lobbies l
        WHERE l.visibility = 'public'
          AND l.status = 'open'
          AND (SELECT count(*) FROM lobby_seats s WHERE s.lobby_id = l.id AND s.seen_at >= $1 AND s.reconnect_until IS NULL)
              BETWEEN 1 AND l.seat_count - 1
        ORDER BY l.created_at DESC
        LIMIT $2`,
      [seenSince, limit]
    );
    const seats = await loadSeats(pool, rows.map((row) => row.id));
    return rows.map((row) => ({ ...row, seats: seats.get(row.id) ?? [] }));
  },

  async listStartedPublicLobbies({ startedSince, limit }) {
    const { rows } = await pool.query(
      `SELECT ${LOBBY_COLUMNS}
         FROM lobbies l
        WHERE l.visibility = 'public'
          AND l.status = 'started'
          AND l.started_at >= $1
          AND l.game_match_id IS NOT NULL
        ORDER BY l.started_at DESC
        LIMIT $2`,
      [startedSince, limit]
    );
    const seats = await loadSeats(pool, rows.map((row) => row.id));
    return rows.map((row) => ({ ...row, seats: seats.get(row.id) ?? [] }));
  },

  // Closes every open lobby nobody has checked in to since `seenSince`, unless
  // a start still holds it, and tells any page still open on one.
  async closeAbandonedLobbies({ seenSince, startLeaseSince }) {
    const { rows } = await pool.query(
      `WITH closed AS (
         UPDATE lobbies l
            SET status = 'closed', closed_reason = 'empty', updated_at = NOW()
          WHERE l.status = 'open'
            AND (l.starting_at IS NULL OR l.starting_at < $2)
            AND NOT EXISTS (
              SELECT 1 FROM lobby_seats s WHERE s.lobby_id = l.id AND s.seen_at >= $1
            )
          RETURNING l.id
       )
       SELECT id, pg_notify($3, id) FROM closed`,
      [seenSince, startLeaseSince, LOBBY_EVENTS_CHANNEL]
    );
    return rows.length;
  },
});
