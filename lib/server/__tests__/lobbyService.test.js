import { describe, expect, it, vi } from "vitest";
import { createLobbyService } from "../lobbies/lobbyService.js";
import { LOBBY_SEAT_TIMEOUT_MS, LOBBY_START_LEASE_MS, lobbyErrors } from "../../shared/lobbyState.js";
import { LOBBY_PRESETS, lobbySettingsKey } from "../../shared/lobbySettings.js";

// The same contract as the Postgres store: changes are kept only when the
// change function returns without throwing. `locked` says whether a change is
// running, which stands in for holding the row lock.
const createMemoryStore = () => {
  const lobbies = new Map();
  const freshSeats = (record, seenSince) => record.seats.filter((seat) => !seat.reconnectUntil && seat.seenAt >= seenSince).length;
  let creating = Promise.resolve();
  const store = {
    lobbies,
    locked: false,
    async insertLobby(record) {
      if (lobbies.has(record.id)) return false;
      lobbies.set(record.id, structuredClone(record));
      return true;
    },
    async readLobby(id) {
      if (!lobbies.has(id)) throw lobbyErrors.notFound();
      return structuredClone(lobbies.get(id));
    },
    async withLobby(id, change) {
      if (!lobbies.has(id)) throw lobbyErrors.notFound();
      store.locked = true;
      try {
        const { record, value } = await change(structuredClone(lobbies.get(id)));
        if (record) lobbies.set(id, structuredClone(record));
        return value;
      } finally {
        store.locked = false;
      }
    },
    async findRematchRoom(matchID, accountId) {
      const room = [...lobbies.values()].find((record) => record.gameMatchID === matchID &&
        record.seats.some((seat) => seat.accountId === accountId));
      return room ? { id: room.id, status: room.status, visibility: room.visibility, archived: false } : null;
    },
    async listOpenPublicLobbies({ seenSince, limit = 50 }) {
      return [...lobbies.values()]
        .filter((record) => record.visibility === "public" && record.status === "open")
        .filter((record) => { const n = freshSeats(record, seenSince); return n >= 1 && n <= record.seatCount - 1; })
        .sort((left, right) => right.createdAt - left.createdAt)
        .slice(0, limit)
        .map((record) => structuredClone(record));
    },
    async listStartedPublicLobbies({ startedSince, limit }) {
      return [...lobbies.values()]
        .filter((record) => record.visibility === "public" && record.status === "started" && record.startedAt >= startedSince)
        .sort((left, right) => right.startedAt - left.startedAt)
        .slice(0, limit)
        .map((record) => structuredClone(record));
    },
    async closeAbandonedLobbies({ seenSince, startLeaseSince }) {
      let closed = 0;
      for (const record of lobbies.values()) {
        if (record.status !== "open" || (record.startingAt && record.startingAt >= startLeaseSince)) continue;
        if (freshSeats(record, seenSince) > 0) continue;
        Object.assign(record, { status: "closed", closedReason: "empty" });
        closed += 1;
      }
      return closed;
    },
    async withCreator(_accountId, create) {
      const result = creating.then(() => create(store));
      creating = result.catch(() => {});
      return result;
    },
    async listAccountOpenLobbies(accountId) {
      return [...lobbies.values()].filter((room) => room.status === "open" &&
        room.seats.some((seat) => seat.accountId === accountId));
    },
    async countRecentLobbies(accountId, since) {
      return [...lobbies.values()].filter((room) => room.hostAccountId === accountId && room.createdAt >= since).length;
    },
  };
  return store;
};

const DUEL_KEY = lobbySettingsKey(LOBBY_PRESETS.duel);
const ready = (service, lobbyId, now, extra = {}) =>
  service.get({ lobbyId, account: guest, now }).then((lobby) =>
    service.updateSeat({ lobbyId, account: guest, patch: { ready: true, settingsKey: lobby.settingsKey, ...extra }, now }));

const createGames = () => {
  const matches = new Map();
  let next = 1;
  return {
    matches,
    create: vi.fn(async ({ numPlayers, setupData }) => {
      const matchID = `game-${next++}`;
      matches.set(matchID, { numPlayers, setupData, seats: {}, gameover: false });
      return matchID;
    }),
    join: vi.fn(async ({ matchID, playerID, account }) => {
      matches.get(matchID).seats[playerID] = account;
      return `creds-${matchID}-${playerID}`;
    }),
    isFinished: vi.fn(async (matchID) => Boolean(matches.get(matchID)?.gameover)),
    isLive: vi.fn(async (matchID) => matches.has(matchID) && !matches.get(matchID).gameover),
  };
};

const account = (id, extra = {}) => ({
  id,
  currentUsername: id,
  avatarEmoji: "🦊",
  avatarColor: "red",
  ...extra,
});

const host = account("host");
const guest = account("guest", { avatarColor: "royal" });
const stranger = account("stranger");

const setup = ({ random = () => 0 } = {}) => {
  const store = createMemoryStore();
  const games = createGames();
  const pauseAlerts = vi.fn(async () => []);
  let ids = 0;
  const service = createLobbyService({
    store,
    games,
    pauseAlerts,
    random,
    makeLobbyId: () => `lobby-${++ids}`,
    logger: { warn: (...args) => process.env.LOBBY_DEBUG && console.log(...args) },
  });
  return { service, store, games, pauseAlerts };
};

const at = (seconds) => new Date(Date.UTC(2026, 11, 3, 12, 0, seconds));

const fullLobby = async (service, options = {}) => {
  const { lobbyId } = await service.create({ account: host, options, now: at(0) });
  await service.join({ lobbyId, account: guest, now: at(1) });
  return lobbyId;
};

describe("lobby service", () => {
  it("renders an invite for its viewer without joining or checking in during prefetch", async () => {
    const { service, store } = setup();
    const lobbyId = await fullLobby(service);
    const before = await store.readLobby(lobbyId);
    const hostPreview = await service.preview({ lobbyId, account: host, now: at(40) });
    expect(hostPreview.viewer).toMatchObject({ seated: true, isHost: true });
    const visitorPreview = await service.preview({ lobbyId, account: stranger, now: at(40) });
    expect(visitorPreview.viewer).toMatchObject({ seated: false, isHost: false });
    expect(visitorPreview.seats.some((seat) => seat.seatKey)).toBe(false);
    expect(await store.readLobby(lobbyId)).toEqual(before);
  });

  it.each([["host", host, guest], ["guest", guest, host]])(
    "returns the %s first and starts a fresh round only after both players return",
    async (_name, first, second) => {
      const { service, store, games } = setup();
      const lobbyId = await fullLobby(service, { settings: { victoryPoints: 13 } });
      await ready(service, lobbyId, at(2));
      const { game } = await service.start({ lobbyId, account: host, now: at(3) });
      const returnToRoom = (account, time = 1000) => service.returnFromMatch({ matchID: game.matchID, account, now: at(time) });
      await expect(returnToRoom(first)).rejects.toMatchObject({ status: 409 });
      games.matches.get(game.matchID).gameover = true;
      await expect(returnToRoom(stranger)).resolves.toBeNull();
      const old = await store.readLobby(lobbyId);
      expect(await returnToRoom(first)).toBe(lobbyId);
      const reopened = await store.readLobby(lobbyId);
      expect(reopened).toMatchObject({ status: "open", hostAccountId: host.id, settings: old.settings, messages: old.messages });
      expect(reopened.seats.map(({ color }) => color)).toEqual(old.seats.map(({ color }) => color));
      expect(reopened.seats.every((seat) => !seat.gameCredentials && !seat.gamePlayerID && !seat.ready)).toBe(true);
      const room = await service.get({ lobbyId, account: first, now: at(1001) });
      expect(room.seats.find((seat) => !seat.isYou)).toMatchObject({ awaitingReturn: true });
      expect(room.canStart).toBe(false);
      if (first === guest) await ready(service, lobbyId, at(1002));
      // The first player stays in the room while the other reviews the board.
      for (const t of [1150, 1300, 1450]) await service.get({ lobbyId, account: first, now: at(t) });
      expect(await returnToRoom(second, 1451)).toBe(lobbyId);
      if (second === guest) await ready(service, lobbyId, at(1452));
      expect(await returnToRoom(first, 1453)).toBe(lobbyId);
      const next = await service.start({ lobbyId, account: host, now: at(1454) });
      expect(next.game.matchID).not.toBe(game.matchID);
      expect((await service.enter({ lobbyId, account: guest, now: at(1455) })).game.credentials)
        .not.toBe(old.seats.find((seat) => seat.accountId === guest.id).gameCredentials);
      expect(await returnToRoom(first, 1456)).toBeNull();
      expect((await store.readLobby(lobbyId)).status).toBe("started");
    }
  );

  it("keeps public lobby results on the existing exit path", async () => {
    const { service, games } = setup();
    const lobbyId = await fullLobby(service, { visibility: "public" });
    await ready(service, lobbyId, at(2));
    const { game } = await service.start({ lobbyId, account: host, now: at(3) });
    games.matches.get(game.matchID).gameover = true;
    expect(await service.returnFromMatch({ matchID: game.matchID, account: guest, now: at(4) })).toBeNull();
    expect((await service.get({ lobbyId, account: host, now: at(5) })).status).toBe("started");
  });

  it("moderates before saving and gives each author a stable lobby-only mute key", async () => {
    const { service } = setup();
    const lobbyId = await fullLobby(service);
    const send = (account, text, n) => service.sendMessage({ lobbyId, account, text,
      requestId: `00000000-0000-0000-0000-00000000000${n}`, now: at(3) });
    await expect(send(guest, "n1gg3r", 1)).rejects.toMatchObject({ status: 400 });
    await send(guest, "this is fucked", 2);
    await send(guest, "ffs", 3);
    await send(stranger, "hello", 4);
    const room = await service.get({ lobbyId, account: host, now: at(4) });
    const chat = room.messages.filter(entry => entry.kind !== "activity");
    expect(chat.map(entry => entry.text)).toEqual(["this is ****ed", "ffs", "hello"]);
    expect(chat[0].chatKey).toBeTruthy();
    expect(chat[0].chatKey).toBe(room.seats[1].chatKey);
    expect(chat[0].chatKey).toBe(chat[1].chatKey);
    expect(chat[0].chatKey).not.toBe(guest.id);
    expect(chat[2].chatKey).toBeTruthy();
    expect(chat[2].chatKey).not.toBe(chat[0].chatKey);
  });

  it("shares chat with viewers, preserves readiness and handles retried sends", async () => {
    const { service } = setup();
    const lobbyId = await fullLobby(service);
    await ready(service, lobbyId, at(2));
    const send = (account, text, requestId = "dc1e31ac-8399-4e40-bdaf-2963fce115fa") =>
      service.sendMessage({ lobbyId, account, text, requestId, now: at(3) });
    const visitorSeat = await service.join({ lobbyId, account: stranger, now: at(2), spectateIfFull: true });
    expect(visitorSeat.viewer.seated).toBe(false);
    await send(stranger, "hello");
    await expect(send(host, " ")).rejects.toMatchObject({ code: "INVALID_LOBBY_REQUEST" });
    await expect(send(host, "x".repeat(281))).rejects.toMatchObject({ code: "INVALID_LOBBY_REQUEST" });
    await send(host, "  Ready?  ");
    await send(host, "Ready?");
    await send(guest, "Yes");
    const room = await service.get({ lobbyId, account: guest, now: at(4) });
    expect(room.canStart).toBe(true);
    const chat = room.messages.filter((message) => message.kind !== "activity");
    expect(chat.map(({ text, name }) => [name, text])).toEqual([["stranger", "hello"], ["host", "Ready?"], ["guest", "Yes"]]);
    expect(room.messages[0]).not.toHaveProperty("accountId");
    expect(chat.map((message) => message.isYou)).toEqual([false, false, true]);
    const visitor = await service.get({ lobbyId, account: null, now: at(4) });
    expect(visitor.messages.map(({ text }) => text)).toEqual(["guest joined the lobby.", "guest is ready.", "hello", "Ready?", "Yes"]);
    expect(visitor.messages[0]).not.toHaveProperty("authorId");
    expect(visitor.seats[1]).not.toHaveProperty("seatKey");
  });

  it("returns correlation IDs only to the sender, including for identical messages and a lost response", async () => {
    const { service } = setup();
    const lobbyId = await fullLobby(service);
    const first = "dc1e31ac-8399-4e40-bdaf-2963fce115fa";
    const second = "f2eb6455-cafd-4ab2-a81d-48f8f383600a";
    const send = (account, requestId) => service.sendMessage({ lobbyId, account, text: "Same", requestId, now: at(2) });
    const acknowledged = await send(guest, first);
    await send(guest, second);
    await send(host, first);
    expect(await send(guest, first)).toEqual(acknowledged);

    const chatFor = async (account) => (await service.get({ lobbyId, account, now: at(3) }))
      .messages.filter((entry) => entry.kind !== "activity");
    const own = await chatFor(guest);
    expect(own.map((entry) => entry.requestId)).toEqual([first, second, undefined]);
    expect(own[0].id).toBe(acknowledged.id);
    expect(new Set(own.map((entry) => entry.id)).size).toBe(3);
    expect((await chatFor(host)).map((entry) => entry.requestId)).toEqual([undefined, undefined, first]);
    for (const entry of await chatFor(null)) {
      expect(entry).not.toHaveProperty("requestId");
      expect(entry).not.toHaveProperty("authorId");
    }
  });

  it("refuses an ambiguous retry after the original history has rolled off", async () => {
    const { service } = setup();
    const lobbyId = await fullLobby(service);
    const anchor = (await service.get({ lobbyId, account: guest, now: at(2) })).messages.at(-1).id;
    const post = (n, extra = {}) => service.sendMessage({ lobbyId, account: guest, now: at(3),
      requestId: `dc1e31ac-8399-4e40-bdaf-${String(n).padStart(12, "0")}`, text: String(n), ...extra });
    const first = await post(0);
    for (let i = 1; i < 100; i++) await post(i);
    // Even with a lapsed anchor, the original row is enough proof.
    expect(await post(0, { retryAfter: anchor })).toEqual(first);
    await post(100);
    await expect(post(0, { retryAfter: anchor })).rejects.toMatchObject({ code: "CHAT_DELIVERY_UNKNOWN" });
    const room = await service.get({ lobbyId, account: guest, now: at(4) });
    expect(room.messages).toHaveLength(100);
    expect(room.messages[0].text).toBe("1");
  });

  it("records committed room activity once, including a blocked Start", async () => {
    const { service, games } = setup();
    const lobbyId = await fullLobby(service);
    const args = { lobbyId, account: host, now: at(2) };
    for (let i = 0; i < 2; i++) {
      await expect(service.start(args)).rejects.toMatchObject({ code: "NOT_READY" });
      await service.join({ ...args, account: guest, spectateIfFull: true });
    }
    expect(games.create).not.toHaveBeenCalled();
    await ready(service, lobbyId, at(3));
    await service.updateSeat({ ...args, account: guest, patch: { ready: false, color: "green" } });
    const patch = { visibility: "public", settings: { victoryPoints: 13 } };
    await service.configure({ ...args, patch });
    await service.configure({ ...args, patch });
    const left = await service.leave({ ...args, account: guest });
    expect(left.messages.map(({ text }) => text)).toEqual([
      "guest joined the lobby.", "Waiting for guest to be ready.", "guest is ready.",
      "guest changed colour to green.", "guest is no longer ready.", "host made the lobby public.",
      "host changed points to win to 13.", "guest left the lobby.",
    ]);
    expect(left.messages.every((entry) => entry.kind === "activity")).toBe(true);
    // Earlier rows keep their original seat colour after a recolour and departure.
    const firstColor = { name: "guest", color: "royal" };
    const nextColor = { name: "guest", color: "green" };
    expect(left.messages[1].parts).toEqual(["Waiting for ", firstColor, " to be ready."]);
    expect(left.messages[2].parts).toEqual([firstColor, " is ready."]);
    expect(left.messages[3].parts).toEqual([nextColor, " changed colour to green."]);
    expect(left.messages.at(-1).parts).toEqual([nextColor, " left the lobby."]);
  });

  it("lets only the host remove the selected visit, including when the guest was ready", async () => {
    const { service } = setup();
    const lobbyId = await fullLobby(service);
    const room = await ready(service, lobbyId, at(2));
    const seatKey = room.seats.find((seat) => seat.isYou).seatKey;
    const remove = (account, time) => service.remove({ lobbyId, account, seatKey, now: at(time) });
    await expect(remove(guest, 3)).rejects.toMatchObject({ code: "NOT_HOST" });
    const waiting = await remove(host, 4);
    expect(waiting.messages.at(-1).parts).toEqual([
      { name: "host", color: "red" }, " kicked ", { name: "guest", color: "royal" }, ".",
    ]);
    expect(waiting.seats).toHaveLength(1);
    expect(waiting.canStart).toBe(false);
    await service.join({ lobbyId, account: guest, rejoin: true, now: at(5) });
    expect((await remove(host, 6)).seats).toHaveLength(2);
  });

  it("ends a kicked account's visits, permits one deliberate return, then blocks that room", async () => {
    const { service } = setup();
    const lobbyId = await fullLobby(service);
    const params = { lobbyId, account: guest, now: at(3) };
    const kick = async () => {
      const args = { ...params, account: host };
      const room = await service.get(args);
      return service.remove({ ...args, seatKey: room.seats[1].seatKey });
    };
    await kick();
    const outside = await service.get(params);
    expect(outside).toMatchObject({ status: "kicked", viewer: { canRejoin: true } });
    expect(outside).not.toHaveProperty("messages");
    expect(await service.join({ ...params, spectateIfFull: true })).toEqual(outside);
    await expect(service.sendMessage({ ...params, requestId: "00000000-0000-0000-0000-000000000001", text: "Hi" }))
      .rejects.toMatchObject({ code: "LOBBY_KICKED" });
    const returned = await service.join({ ...params, rejoin: true });
    expect(returned.seats[1]).toMatchObject({ ready: false, isYou: true });
    const hostView = await kick();
    expect(hostView.seats).toHaveLength(1);
    expect(await service.join({ ...params, rejoin: true })).toMatchObject({ status: "kicked", viewer: { canRejoin: false, kickCount: 2 } });
    const other = await service.create({ account: stranger, now: at(4) });
    expect((await service.join({ ...params, lobbyId: other.lobbyId })).viewer.seated).toBe(true);
  });

  it("can issue the second kick to a returning spectator in a full lobby", async () => {
    const { service } = setup();
    const lobbyId = await fullLobby(service);
    const args = { lobbyId, account: host, now: at(2) };
    const first = await service.get(args);
    await service.remove({ ...args, seatKey: first.seats[1].seatKey });
    await service.join({ ...args, account: stranger });
    const returned = await service.join({ ...args, account: guest, spectateIfFull: true, rejoin: true });
    expect(returned.viewer.seated).toBe(false);
    const latest = (await service.get(args)).messages.at(-1);
    expect(latest.kickName).toBe(guest.currentUsername);
    await service.remove({ ...args, seatKey: latest.kickKey });
    expect((await service.get({ ...args, account: guest })).viewer).toMatchObject({ canRejoin: false, kickCount: 2 });
  });

  it("a readiness check cannot start a game if Ready changes in flight", async () => {
    const { service, games } = setup();
    const lobbyId = await fullLobby(service);
    await ready(service, lobbyId, at(2));
    expect(await service.start({ lobbyId, account: host, now: at(3), checkOnly: true })).toEqual({ checked: true });
    expect(games.create).not.toHaveBeenCalled();
  });

  it("keeps a refreshed or second guest tab seated and frees the last closed seat", async () => {
    const { service } = setup();
    const lobbyId = await fullLobby(service);
    const room = await ready(service, lobbyId, at(2));
    const seatKey = room.seats.find((seat) => seat.isYou).seatKey;
    const presence = (page, open, time) => service.pagePresence({ lobbyId, account: guest, seatKey,
      pageId: `52378692-02f1-4169-9f28-00000000000${page}`, open, now: at(time) });
    const get = (time) => service.get({ lobbyId, account: host, now: at(time) });
    await presence(1, true, 3);
    await presence(1, false, 4);
    expect((await get(5)).canStart).toBe(false);
    expect((await get(5)).seats).toHaveLength(1);
    await presence(2, true, 6);
    await presence(3, true, 7);
    await presence(2, false, 8);
    expect((await get(16)).canStart).toBe(true);
    await presence(3, false, 17);
    await presence(3, true, 18); // A check-in which overtook the final departure.
    expect((await get(24)).seats).toHaveLength(1);
    await service.join({ lobbyId, account: guest, now: at(25) });
    await presence(3, false, 26);
    expect((await get(33)).seats).toHaveLength(2);
  });

  it("opens a departed seat immediately and keeps a late reconnect from evicting its replacement", async () => {
    const { service } = setup();
    const lobbyId = await fullLobby(service, { visibility: "public" });
    const { seats } = await ready(service, lobbyId, at(2));
    const visit = { lobbyId, account: guest, seatKey: seats[1].seatKey, pageId: "05cabba3-17be-42f6-8cd0-bc68e8393148" };
    await service.pagePresence({ ...visit, open: false, now: at(3) });
    const spectator = await service.get({ lobbyId, account: stranger, now: at(3) });
    expect(spectator.seats).toHaveLength(1);
    expect((await service.listPublic({ now: at(3) })).open[0].players).toHaveLength(1);
    await service.join({ lobbyId, account: stranger, now: at(3) });
    await service.pagePresence({ ...visit, pageId: "301a1902-dc03-4ad9-a0bb-6f29debd8f4c", open: true, now: at(4) });
    const returning = await service.get({ lobbyId, account: guest, now: at(4) });
    expect(returning.viewer.seated).toBe(false);
    expect(returning.seats[1]).toMatchObject({ name: "stranger", ready: false });
  });

  it("keeps the chosen baseline across edits and resets to that preset", async () => {
    const { service } = setup();
    const lobbyId = await fullLobby(service, { preset: "standard" });
    const configure = (patch) => service.configure({ lobbyId, account: host, now: at(2), patch });
    const edits = { board: "duel-fair-official-v1", dice: "balanced", victoryPoints: 15 };
    let room = await configure({ settings: edits });
    expect(room).toMatchObject({ preset: "custom", basePreset: "standard", settings: edits });
    room = await configure({ settings: { timer: "fast" } });
    expect(room.settings).toMatchObject({ ...edits, timer: "fast" });
    room = await configure({ settings: { preset: "standard" } });
    expect(room.rulePreferences).toEqual({ basePreset: "standard" });
    expect(room.settings).toEqual(LOBBY_PRESETS.standard);
  });

  it("closes the room if the host leaves while the last guest tab is departing", async () => {
    const { service } = setup();
    const lobbyId = await fullLobby(service);
    const { seats } = await service.get({ lobbyId, account: guest, now: at(2) });
    const seatKey = seats.find((seat) => seat.isYou).seatKey;
    await service.pagePresence({ lobbyId, account: guest, seatKey, pageId: "87fb5245-26f1-4a50-a643-5bd12805b9cf",
      open: false, now: at(3) });
    expect(await service.leave({ lobbyId, account: host, now: at(4) })).toMatchObject({ status: "closed", seats: [] });
  });

  it("creates a private Duel lobby with the host seated in their own colour", async () => {
    const { service } = setup();
    const { lobbyId, lobbyUrl, lobby } = await service.create({ account: host, options: {}, now: at(0) });
    expect(lobbyUrl).toBe(`/lobby/${lobbyId}`);
    expect(lobby).toMatchObject({ visibility: "private", status: "open", preset: "duel", viewer: { seated: true, isHost: true } });
    expect(lobby.seats).toEqual([expect.objectContaining({ name: "host", color: "red", isHost: true, isYou: true })]);
  });

  it("reuses a creation request across concurrent duplicates and a later retry", async () => {
    const { service, store } = setup();
    const options = { requestId: "a13892a6-e877-433a-a61c-eeb2e40ec0e1", visibility: "public" };
    const create = (account, now) => service.create({ account, options, now });
    const [first, concurrent] = await Promise.all([create(host, at(0)), create(host, at(0))]);
    expect(concurrent.lobbyId).toBe(first.lobbyId);
    await service.join({ lobbyId: first.lobbyId, account: guest, now: at(1) });
    await service.leave({ lobbyId: first.lobbyId, account: host, now: at(2) });
    expect((await create(host, at(3))).lobby).toMatchObject({
      id: first.lobbyId, viewer: { seated: false, isHost: false },
    });
    expect((await create(guest, at(3))).lobbyId).toBe(first.lobbyId);
    expect((await create(stranger, at(3))).lobbyId).not.toBe(first.lobbyId);
    expect(store.lobbies.size).toBe(2);
  });

  it("keeps a delayed settings request from overwriting a newer value", async () => {
    const { service } = setup();
    const { lobbyId } = await service.create({ account: host, now: at(0) });
    const settings = (victoryPoints) => service.configure({
      lobbyId, account: host, now: at(2),
      patch: { settings: { victoryPoints }, expected: { settingsKey: DUEL_KEY } },
    });

    await settings(17);
    await expect(settings(16)).rejects.toMatchObject({ code: "LOBBY_SETTINGS_CONFLICT" });
    const lobby = await service.get({ lobbyId, account: host, now: at(3) });
    expect(lobby.settings.victoryPoints).toBe(17);
  });

  it.each(["coral", "maroon"])("gives an arriving %s guest a distinct colour when the host is red", async (color) => {
    const { service } = setup();
    const { lobbyId } = await service.create({ account: host, now: at(0) });
    const lobby = await service.join({ lobbyId, account: account("guest", { avatarColor: color }), now: at(1) });
    const guestSeat = lobby.seats.find((seat) => seat.isYou);
    expect(guestSeat.color).not.toBe(color);
    expect(guestSeat.color).not.toBe("red");
  });

  it("refuses a third player and a colour too close to another player's", async () => {
    const { service } = setup();
    const lobbyId = await fullLobby(service);
    await expect(service.join({ lobbyId, account: stranger, now: at(2) })).rejects.toMatchObject({ code: "LOBBY_FULL" });
    await expect(service.updateSeat({ lobbyId, account: guest, patch: { color: "coral" }, now: at(2) }))
      .rejects.toMatchObject({ code: "COLOR_TAKEN" });
    const lobby = await service.updateSeat({ lobbyId, account: guest, patch: { color: "green" }, now: at(2) });
    expect(lobby.seats.find((seat) => seat.isYou).color).toBe("green");
  });

  it("assigns a distinct seat colour on arrival and releases close shades when the opponent switches", async () => {
    const { service } = setup();
    const { lobbyId } = await service.create({ account: { ...host, avatarColor: "gold" }, now: at(0) });
    const room = await service.join({ lobbyId, account: { ...guest, avatarColor: "orange" }, now: at(1) });
    expect(room.seats.find((seat) => seat.isYou).color).toBe("red");
    const pick = (account, color, tick) => service.updateSeat({ lobbyId, account, patch: { color }, now: at(tick) });
    await expect(pick(guest, "orange", 2)).rejects.toMatchObject({ code: "COLOR_TAKEN" });
    await pick(host, "royal", 3);
    await expect(pick(guest, "violet", 4)).rejects.toMatchObject({ code: "COLOR_TAKEN" });
    const updated = await pick(guest, "orange", 5);
    expect(updated.seats.find((seat) => seat.isYou).color).toBe("orange");
    await expect(pick(host, "gold", 6)).rejects.toMatchObject({ code: "COLOR_TAKEN" });
  });

  it("lets only the host change settings, and asks guests to ready up again after a change", async () => {
    const { service } = setup();
    const lobbyId = await fullLobby(service);
    await ready(service, lobbyId, at(2));
    await expect(service.configure({ lobbyId, account: guest, patch: { settings: { victoryPoints: 10 } }, now: at(3) }))
      .rejects.toMatchObject({ code: "NOT_HOST" });

    const lobby = await service.configure({ lobbyId, account: host, patch: { settings: { victoryPoints: 12, timer: "fast" } }, now: at(3) });
    expect(lobby.settings).toMatchObject({ victoryPoints: 12, timer: "fast" });
    expect(lobby.preset).toBe("custom");
    expect(lobby.basePreset).toBe("duel");
    expect(lobby.seats.find((seat) => !seat.isHost).ready).toBe(false);
  });

  it("switches to a preset in one change and keeps a guest's ready when nothing changed", async () => {
    const { service } = setup();
    const lobbyId = await fullLobby(service);
    await ready(service, lobbyId, at(2));
    const same = await service.configure({ lobbyId, account: host, patch: { settings: { preset: "duel" } }, now: at(3) });
    expect(same.seats.find((seat) => !seat.isHost).ready).toBe(true);
    const standard = await service.configure({ lobbyId, account: host, patch: { settings: { preset: "standard" } }, now: at(4) });
    expect(standard).toMatchObject({ preset: "standard", settings: { victoryPoints: 10, discardLimit: 7, dice: "random" } });
  });

  it("rejects settings outside what the game supports", async () => {
    const { service } = setup();
    const lobbyId = await fullLobby(service);
    await expect(service.configure({ lobbyId, account: host, patch: { settings: { victoryPoints: 99 } }, now: at(2) }))
      .rejects.toMatchObject({ status: 400 });
    await expect(service.configure({ lobbyId, account: host, patch: { settings: { allowPlayerTrades: true } }, now: at(2) }))
      .rejects.toMatchObject({ status: 400 });
  });

  it("only starts once the lobby is full and every guest is ready", async () => {
    const { service } = setup();
    const { lobbyId } = await service.create({ account: host, now: at(0) });
    await expect(service.start({ lobbyId, account: host, now: at(1) })).rejects.toMatchObject({ code: "LOBBY_NOT_FULL" });
    await service.join({ lobbyId, account: guest, now: at(1) });
    await expect(service.start({ lobbyId, account: host, now: at(2) })).rejects.toMatchObject({ code: "NOT_READY" });
    await expect(service.start({ lobbyId, account: guest, now: at(2) })).rejects.toMatchObject({ code: "NOT_HOST" });
  });

  it("starts a game with the lobby's settings, seats and colours, and hands each player only their own seat", async () => {
    const { service, games, pauseAlerts } = setup();
    const lobbyId = await fullLobby(service);
    await service.configure({ lobbyId, account: host, patch: { settings: { preset: "standard", firstPlayer: "guest" } }, now: at(2) });
    await ready(service, lobbyId, at(3), { color: "green" });

    const { lobby, game } = await service.start({ lobbyId, account: host, now: at(4) });
    expect(lobby.status).toBe("started");
    expect(game).toEqual({ matchID: "game-1", playerID: "1", credentials: "creds-game-1-1" });

    const match = games.matches.get("game-1");
    expect(match.setupData).toMatchObject({
      boardSourceId: "generated-official-spiral-v1",
      rules: { victoryPointsToWin: 10, discardLimit: 7, diceMode: "random" },
      gameSettings: { turnTimer: "standard" },
      lobbyId,
    });
    expect(match.seats["0"]).toMatchObject({ id: "guest", avatarColor: "green" });
    expect(match.seats["1"]).toMatchObject({ id: "host", avatarColor: "red" });
    expect(pauseAlerts).toHaveBeenCalledWith({ accountIds: ["host", "guest"], matchID: "game-1" });

    await expect(service.enter({ lobbyId, account: guest, now: at(5) })).resolves.toMatchObject({
      game: { matchID: "game-1", playerID: "0", credentials: "creds-game-1-0" },
    });
    await expect(service.enter({ lobbyId, account: stranger, now: at(5) })).rejects.toMatchObject({ code: "NOT_SEATED" });
  });

  it("shows a started lobby to a visitor as a game to watch, without anyone's credentials", async () => {
    const { service } = setup();
    const lobbyId = await fullLobby(service);
    await ready(service, lobbyId, at(2));
    await service.start({ lobbyId, account: host, now: at(3) });
    const lobby = await service.get({ lobbyId, account: null, now: at(4) });
    expect(lobby).toMatchObject({ status: "started", gameMatchID: "game-1", viewer: { seated: false } });
    expect(JSON.stringify(lobby)).not.toContain("creds-");
  });

  it("hands the lobby to the guest when the host leaves, and closes it when the last player leaves", async () => {
    const { service } = setup();
    const lobbyId = await fullLobby(service);
    await service.leave({ lobbyId, account: host, now: at(2) });
    const asGuest = await service.get({ lobbyId, account: guest, now: at(3) });
    expect(asGuest).toMatchObject({ status: "open", viewer: { isHost: true } });
    await service.configure({ lobbyId, account: guest, patch: { settings: { victoryPoints: 11 } }, now: at(4) });

    const empty = await service.leave({ lobbyId, account: guest, now: at(5) });
    expect(empty).toMatchObject({ status: "closed", closedReason: "empty" });
  });

  it("gives up a seat that stopped checking in, and hands over a host who vanished", async () => {
    const { service } = setup();
    const lobbyId = await fullLobby(service);
    const later = new Date(at(1).getTime() + LOBBY_SEAT_TIMEOUT_MS - 1000);
    // Only the guest keeps polling.
    await service.get({ lobbyId, account: guest, now: later });
    const afterTimeout = new Date(at(0).getTime() + LOBBY_SEAT_TIMEOUT_MS + 1000);
    const lobby = await service.get({ lobbyId, account: guest, now: afterTimeout });
    expect(lobby.seats).toHaveLength(1);
    expect(lobby.viewer.isHost).toBe(true);
  });

  it("closes for everyone when the host closes it", async () => {
    const { service } = setup();
    const lobbyId = await fullLobby(service);
    await expect(service.close({ lobbyId, account: guest, now: at(2) })).rejects.toMatchObject({ code: "NOT_HOST" });
    await service.close({ lobbyId, account: host, now: at(2) });
    await expect(service.get({ lobbyId, account: guest, now: at(3) })).resolves.toMatchObject({ status: "closed", closedReason: "host-closed" });
    await expect(service.join({ lobbyId, account: stranger, now: at(3) })).rejects.toMatchObject({ code: "LOBBY_CLOSED" });
  });

  it("lists a newly freed seat immediately after a full room was omitted", async () => {
    const { service } = setup();
    const lobbyId = await fullLobby(service, { visibility: "public" });
    const now = at(4);
    expect((await service.listPublic({ now })).open).toEqual([]);
    await service.leave({ lobbyId, account: guest, now });
    expect((await service.listPublic({ now })).open).toMatchObject([{ id: lobbyId, hostName: host.currentUsername }]);
    await service.leave({ lobbyId, account: host, now });
    expect((await service.listPublic({ now })).open).toEqual([]);
  });

  it("lists open public lobbies and live public games, never private ones or finished games", async () => {
    const { service, games } = setup();
    const { lobbyId: openId } = await service.create({ account: account("a"), options: { visibility: "public" }, now: at(0) });
    await service.create({ account: account("b"), options: { visibility: "private" }, now: at(0) });
    const liveId = await fullLobby(service, { visibility: "public" });
    await ready(service, liveId, at(2));
    await service.start({ lobbyId: liveId, account: host, now: at(3) });

    let listing = await service.listPublic({ now: at(4) });
    expect(listing.open.map((lobby) => lobby.id)).toEqual([openId]);
    expect(listing.live.map((lobby) => lobby.id)).toEqual([liveId]);
    expect(listing.live[0].gameMatchID).toBe("game-1");

    // The live list is shared for a few seconds and a game's liveness for 30 s.
    games.matches.get("game-1").gameover = true;
    expect((await service.listPublic({ now: at(5) })).live).toHaveLength(1);
    listing = await service.listPublic({ now: at(40) });
    expect(listing.live).toEqual([]);
  });

  it("leaves the lobby open when the game server fails, and a retry starts it", async () => {
    const { service, games, store } = setup();
    const lobbyId = await fullLobby(service);
    await ready(service, lobbyId, at(2));
    games.join.mockRejectedValueOnce(Object.assign(new Error("down"), { status: 502 }));
    await expect(service.start({ lobbyId, account: host, now: at(3) })).rejects.toMatchObject({ code: "START_FAILED", status: 503 });
    expect(store.lobbies.get(lobbyId)).toMatchObject({ status: "open", startToken: null, startingAt: null });
    await expect(service.start({ lobbyId, account: host, now: at(4) })).resolves.toMatchObject({ game: { matchID: "game-2" } });
  });

  it("talks to the game server without holding the lobby, and holds off other changes meanwhile", async () => {
    const { service, games, store } = setup();
    const lobbyId = await fullLobby(service);
    await ready(service, lobbyId, at(2));
    let release;
    const createMatch = games.create.getMockImplementation();
    games.create.mockImplementationOnce(async (options) => {
      expect(store.locked).toBe(false);
      await new Promise((resolve) => { release = resolve; });
      return createMatch(options);
    });
    const starting = service.start({ lobbyId, account: host, now: at(3) });
    await vi.waitFor(() => expect(release).toBeTypeOf("function"));

    await expect(service.get({ lobbyId, account: guest, now: at(4) })).resolves.toMatchObject({ starting: true, canStart: false });
    await expect(service.start({ lobbyId, account: host, now: at(4) })).rejects.toMatchObject({ code: "LOBBY_STARTING" });
    await expect(service.leave({ lobbyId, account: guest, now: at(4) })).rejects.toMatchObject({ code: "LOBBY_STARTING" });
    await expect(service.configure({ lobbyId, account: host, patch: { settings: { victoryPoints: 12 } }, now: at(4) }))
      .rejects.toMatchObject({ code: "LOBBY_STARTING" });

    release();
    await expect(starting).resolves.toMatchObject({ lobby: { status: "started", gameMatchID: "game-1" } });
    expect(games.create).toHaveBeenCalledTimes(1);
  });

  it("lets a start that died part-way lapse, so the host can start again", async () => {
    const { service, store } = setup();
    const lobbyId = await fullLobby(service);
    await ready(service, lobbyId, at(2));
    Object.assign(store.lobbies.get(lobbyId), { startingAt: at(3), startToken: "crashed" });
    await expect(service.start({ lobbyId, account: host, now: at(4) })).rejects.toMatchObject({ code: "LOBBY_STARTING" });
    const later = new Date(at(3).getTime() + LOBBY_START_LEASE_MS + 1000);
    await service.get({ lobbyId, account: guest, now: later });
    await expect(service.start({ lobbyId, account: host, now: later })).resolves.toMatchObject({ lobby: { status: "started" } });
  });

  it("only counts a guest's ready for the settings they were shown", async () => {
    const { service } = setup();
    const lobbyId = await fullLobby(service);
    await service.configure({ lobbyId, account: host, patch: { settings: { victoryPoints: 12 } }, now: at(2) });
    // The guest's page still shows Duel when they press Ready.
    await expect(service.updateSeat({ lobbyId, account: guest, patch: { ready: true, settingsKey: DUEL_KEY }, now: at(3) }))
      .rejects.toMatchObject({ code: "SETTINGS_CHANGED", status: 409 });
    await expect(service.updateSeat({ lobbyId, account: guest, patch: { ready: true }, now: at(3) }))
      .rejects.toMatchObject({ code: "SETTINGS_CHANGED" });
    const lobby = await ready(service, lobbyId, at(4));
    expect(lobby.seats.find((seat) => seat.isYou).ready).toBe(true);
    // Unready never needs a key.
    await expect(service.updateSeat({ lobbyId, account: guest, patch: { ready: false }, now: at(5) })).resolves.toBeTruthy();
  });

  it("a reversal can fence a delayed seat write even when the reversal is a no-op", async () => {
    const { service } = setup();
    const lobbyId = await fullLobby(service);
    const room = await service.get({ lobbyId, account: guest, now: at(2) });
    const own = room.seats.find((seat) => seat.isYou);
    const apply = (ready, editVersion) => service.updateSeat({ lobbyId, account: guest, now: at(3),
      patch: { ready, seatKey: own.seatKey, editVersion, isHost: false, settingsKey: room.settingsKey } });
    const confirmed = await apply(false, 0);
    expect(confirmed.seats.find((seat) => seat.isYou)).toMatchObject({ ready: false, editVersion: 1 });
    await expect(apply(true, 0)).rejects.toMatchObject({ code: "SEAT_CHANGED" });
    await expect(apply(true, 1)).resolves.toMatchObject({ seats: expect.arrayContaining([expect.objectContaining({ ready: true, editVersion: 2 })]) });
  });

  it("rejects a queued guest colour after a host handover and a queued unready after a rules change", async () => {
    const { service } = setup();
    const lobbyId = await fullLobby(service);
    const args = { lobbyId, account: guest, now: at(4) };
    const room = await service.get(args);
    const guard = { seatKey: room.seats.find((seat) => seat.isYou).seatKey, settingsKey: room.settingsKey, isHost: false };
    await service.configure({ lobbyId, account: host, patch: { settings: { victoryPoints: 12 } }, now: at(5) });
    await expect(service.updateSeat({ ...args, patch: { ...guard, ready: false } })).rejects.toMatchObject({ code: "SETTINGS_CHANGED" });
    await service.leave({ lobbyId, account: host, now: at(6) });
    await expect(service.updateSeat({ ...args, patch: { ...guard, color: "green" } })).rejects.toMatchObject({ code: "SEAT_CHANGED" });
  });

  it("keeps departure recoverable when the browser has switched accounts before identity loaded", async () => {
    const { service } = setup();
    const lobbyId = await fullLobby(service);
    const room = await service.get({ lobbyId, account: guest, now: at(2) });
    const seatKey = room.seats.find((seat) => seat.isYou).seatKey;
    await expect(service.leave({ lobbyId, account: host, seatKey, now: at(3) })).rejects.toMatchObject({ code: "ACCOUNT_CHANGED" });
  });

  it("ignores a delayed departure after the same account takes a fresh seat", async () => {
    const { service } = setup();
    const lobbyId = await fullLobby(service);
    const args = { lobbyId, account: guest };
    const room = await service.get({ ...args, now: at(2) });
    const seatKey = room.seats.find((seat) => seat.isYou).seatKey;
    await service.leave({ ...args, seatKey, now: at(3) });
    const joined = await service.join({ ...args, now: at(4) });
    const stale = await service.leave({ ...args, seatKey, now: at(5) });
    expect(stale.seats).toEqual(joined.seats);
    expect(stale.viewer.seated).toBe(true);
    expect(stale.messages).toEqual(joined.messages);
  });

  it("returns the existing private, full room for either seated account until their seat is released", async () => {
    const { service } = setup();
    const lobbyId = await fullLobby(service);
    for (const account of [guest, host]) {
      const rooms = await service.listAccountRooms({ account, now: at(2) });
      expect(rooms).toMatchObject([{ id: lobbyId, visibility: "private" }]);
      expect((await service.create({ account, now: at(3) })).lobbyId).toBe(lobbyId);
    }
    expect(await service.listAccountRooms({ account: stranger, now: at(4) })).toEqual([]);
    const later = new Date(at(1).getTime() + LOBBY_SEAT_TIMEOUT_MS + 1);
    expect((await service.create({ account: host, now: later })).lobbyId).not.toBe(lobbyId);
  });

  it("holds the host through reload or closing a duplicate tab, then hands over after the last tab closes", async () => {
    const { service } = setup();
    const lobbyId = await fullLobby(service);
    const room = await service.get({ lobbyId, account: host, now: at(2) });
    const seatKey = room.seats.find((s) => s.isYou).seatKey;
    const report = (page, open, time) => service.pagePresence({ lobbyId, account: host, seatKey, open,
      pageId: `52378692-02f1-4169-9f28-00000000000${page}`, now: at(time) });
    await report(1, true, 2);
    await report(2, true, 3);
    await report(1, false, 4);
    expect((await service.get({ lobbyId, account: host, now: at(12) })).viewer.isHost).toBe(true);
    await report(2, false, 13);
    expect((await service.join({ lobbyId, account: stranger, spectateIfFull: true, now: at(14) })).viewer.seated).toBe(false);
    await report(3, true, 15);
    expect((await service.get({ lobbyId, account: host, now: at(16) })).viewer.isHost).toBe(true);
    await report(3, false, 17);
    expect(await service.listAccountRooms({ account: host, now: at(24) })).toEqual([]);
    expect((await service.get({ lobbyId, account: guest, now: at(24) })).viewer.isHost).toBe(true);
  });

  it("closes abandoned lobbies and keeps them off the public list", async () => {
    const { service, store } = setup();
    const { lobbyId: abandoned } = await service.create({ account: account("gone"), options: { visibility: "public" }, now: at(0) });
    const later = new Date(at(0).getTime() + LOBBY_SEAT_TIMEOUT_MS + 1000);
    const { lobbyId: fresh } = await service.create({ account: account("here"), options: { visibility: "public" }, now: later });
    const listing = await service.listPublic({ now: later });
    expect(listing.open.map((lobby) => lobby.id)).toEqual([fresh]);
    expect(store.lobbies.get(abandoned)).toMatchObject({ status: "closed", closedReason: "empty" });
  });
});
