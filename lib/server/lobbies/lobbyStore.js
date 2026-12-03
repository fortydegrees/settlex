import { getPool } from "../db/getPool.js";
import { lobbyErrors } from "../../shared/lobbyState.js";
import { LOBBY_EVENTS_CHANNEL } from "./lobbyEvents.js";

const LOBBY_COLUMNS = `
  l.id, l.visibility, l.status, l.closed_reason AS "closedReason",
  l.host_account_id AS "hostAccountId", l.seat_count AS "seatCount",
  l.settings_json AS settings, l.game_match_id AS "gameMatchID",
  l.created_at AS "createdAt", l.started_at AS "startedAt"`;

const SEAT_COLUMNS = `
  s.lobby_id AS "lobbyId", s.account_id AS "accountId",
  a.current_username AS name, a.avatar_emoji AS emoji,
  s.joined_at AS "joinedAt", s.seen_at AS "seenAt", s.color, s.ready,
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
       (lobby_id, account_id, joined_at, seen_at, color, ready, game_player_id, game_credentials)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (lobby_id, account_id) DO UPDATE
       SET seen_at = EXCLUDED.seen_at,
           color = EXCLUDED.color,
           ready = EXCLUDED.ready,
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
    ]
  );

const writeLobby = async (db, record) => {
  await db.query(
    `UPDATE lobbies
        SET visibility = $2, status = $3, closed_reason = $4, host_account_id = $5,
            settings_json = $6, game_match_id = $7, started_at = $8, updated_at = NOW()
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
      new Date(seat.seenAt).getTime() === new Date(other.seenAt).getTime() &&
      seat.color === other.color &&
      Boolean(seat.ready) === Boolean(other.ready) &&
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
  !sameSeats(before.seats, after.seats);

export const createLobbyStore = ({ pool = getPool() } = {}) => ({
  async insertLobby(record) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        `INSERT INTO lobbies (id, visibility, status, host_account_id, seat_count, settings_json, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          record.id,
          record.visibility,
          record.status,
          record.hostAccountId,
          record.seatCount,
          JSON.stringify(record.settings),
          record.createdAt,
        ]
      );
      for (const seat of record.seats) await upsertSeat(client, record.id, seat);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      throw error;
    } finally {
      client.release();
    }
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

  async listPublicLobbies({ startedSince, limit = 50 }) {
    const { rows } = await pool.query(
      `SELECT ${LOBBY_COLUMNS}
         FROM lobbies l
        WHERE l.visibility = 'public'
          AND (l.status = 'open' OR (l.status = 'started' AND l.started_at >= $1))
        ORDER BY COALESCE(l.started_at, l.created_at) DESC
        LIMIT $2`,
      [startedSince, limit]
    );
    const seats = await loadSeats(pool, rows.map((row) => row.id));
    return rows.map((row) => ({ ...row, seats: seats.get(row.id) ?? [] }));
  },
});
