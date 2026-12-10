import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createGuestAccount } from "../accounts/createGuestAccount.js";
import { createLobbyService } from "../lobbies/lobbyService.js";
import { createLobbyStore } from "../lobbies/lobbyStore.js";

const url = process.env.MATCH_ALERT_POSTGRES_URL;
const suffix = randomUUID().replaceAll("-", "").slice(0, 10);
const userIds = [];
let pool;
let store;

const minutesAgo = (now, minutes) => new Date(now.getTime() - minutes * 60_000);

(url ? describe : describe.skip)("lobby store on PostgreSQL", () => {
  const now = new Date();
  beforeAll(() => {
    pool = new pg.Pool({ connectionString: url });
    store = createLobbyStore({ pool });
  });
  afterAll(async () => {
    await pool.query("DELETE FROM auth_users WHERE id = ANY($1::text[])", [userIds]);
    await pool.end();
  });

  const createAccount = async (label) => {
    const id = `${label}_${suffix}`;
    userIds.push(id);
    await pool.query("INSERT INTO auth_users (id,name,email) VALUES ($1,$1,$2)", [id, `${id}@example.invalid`]);
    await createGuestAccount({ pool, accountId: id, username: `${label}${suffix}`, avatarEmoji: "🧪", avatarColor: "sky" });
    return id;
  };

  const seat = (accountId, seenAt) => ({ accountId, joinedAt: seenAt, seenAt, color: "red", ready: false });
  const lobby = (id, hostAccountId, { seats, createdAt = now, visibility = "public" }) => ({
    id: `${id}${suffix}`, visibility, status: "open", hostAccountId, seatCount: 2,
    settings: { victoryPoints: 15 }, createdAt, seats,
  });

  const insertFixture = (record) => store.withCreator(record.hostAccountId, (queries) => queries.insertLobby(record));

  it("keeps a start's lease through a locked change and a plain read", async () => {
    const host = await createAccount("lease");
    const record = lobby("lease", host, { seats: [seat(host, now)] });
    await insertFixture(record);
    await store.withLobby(record.id, (current) => ({ record: { ...current, startingAt: now, startToken: "tok" } }));
    const read = await store.readLobby(record.id);
    expect(read).toMatchObject({ startToken: "tok" });
    expect(new Date(read.startingAt).getTime()).toBe(now.getTime());
  });

  it("serializes simultaneous rematch returns and preserves a later Ready on retry", async () => {
    const host = await createAccount("rmh");
    const guest = await createAccount("rmg");
    const room = lobby("rematch", host, { seats: [seat(host, now), seat(guest, now)], visibility: "private" });
    const matchID = `round-${suffix}`;
    await insertFixture(room);
    await store.withLobby(room.id, (current) => ({ record: { ...current, status: "started", startedAt: now, gameMatchID: matchID } }));
    const service = createLobbyService({ store, games: { isFinished: async () => true } });
    const back = (id) => service.returnFromMatch({ matchID, account: { id }, now });
    expect(await Promise.all([back(host), back(guest)])).toEqual([room.id, room.id]);
    const returned = await service.get({ lobbyId: room.id, account: { id: guest }, now });
    expect(returned.canStart).toBe(false);
    await service.updateSeat({ lobbyId: room.id, account: { id: guest }, now, patch: { ready: true, settingsKey: returned.settingsKey } });
    await back(host);
    expect((await service.get({ lobbyId: room.id, account: { id: host }, now })).canStart).toBe(true);
  });

  it("serializes competing writes to the same seat version, including no-op edits", async () => {
    const host = await createAccount("edit");
    const record = lobby("edit", host, { seats: [seat(host, now)] });
    await insertFixture(record);
    const service = createLobbyService({ store });
    const args = { lobbyId: record.id, account: { id: host }, now };
    const edit = (color) => service.updateSeat({ ...args, patch: { color, editVersion: 0 } });
    const results = await Promise.allSettled([edit("red"), edit("green")]);
    expect(results.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
    expect(results.find(({ status }) => status === "rejected").reason.code).toBe("SEAT_CHANGED");
    const stored = await store.readLobby(record.id);
    expect(stored.seats[0].editVersion).toBe(1);
    expect(stored.seats[0].color).toBe(results[0].status === "fulfilled" ? "red" : "green");
  });

  it("lists only lobbies someone is still in with a seat free, and closes abandoned ones", async () => {
    const live = await createAccount("live");
    const gone = await createAccount("gone");
    const full = await createAccount("full");
    const fullGuest = await createAccount("fullg");
    const fresh = lobby("fresh", live, { seats: [seat(live, now)] });
    const abandoned = lobby("aband", gone, { seats: [seat(gone, minutesAgo(now, 10))], createdAt: minutesAgo(now, 10) });
    const filled = lobby("filled", full, { seats: [seat(full, now), seat(fullGuest, now)] });
    for (const record of [fresh, abandoned, filled]) await insertFixture(record);

    const listed = await store.listOpenPublicLobbies({ seenSince: minutesAgo(now, 5), limit: 500 });
    const ids = listed.map((record) => record.id);
    expect(ids).toContain(fresh.id);
    expect(ids).not.toContain(abandoned.id);
    expect(ids).not.toContain(filled.id);

    await store.closeAbandonedLobbies({ seenSince: minutesAgo(now, 5), startLeaseSince: minutesAgo(now, 1) });
    expect(await store.readLobby(abandoned.id)).toMatchObject({ status: "closed", closedReason: "empty" });
    expect(await store.readLobby(fresh.id)).toMatchObject({ status: "open" });
  });

  it("returns one room for concurrent create requests with different keys", async () => {
    const host = await createAccount("cap");
    const service = createLobbyService({ store });
    const create = () => service.create({ account: { id: host }, now, options: { requestId: randomUUID() } });
    const results = await Promise.all([create(), create(), create()]);
    expect(new Set(results.map((room) => room.lobbyId)).size).toBe(1);
    expect(await store.listAccountOpenLobbies(host)).toHaveLength(1);
    await service.leave({ lobbyId: results[0].lobbyId, account: { id: host }, now });
    expect((await create()).lobbyId).not.toBe(results[0].lobbyId);
  });
});
