import { describe, expect, it, vi } from "vitest";
import { createLobbyService } from "../lobbies/lobbyService.js";
import { LOBBY_SEAT_TIMEOUT_MS, LOBBY_START_LEASE_MS, lobbyErrors } from "../../shared/lobbyState.js";
import { LOBBY_PRESETS, lobbySettingsKey } from "../../shared/lobbySettings.js";

// The same contract as the Postgres store: changes are kept only when the
// change function returns without throwing. `locked` says whether a change is
// running, which stands in for holding the row lock.
const createMemoryStore = () => {
  const lobbies = new Map();
  const freshSeats = (record, seenSince) => record.seats.filter((seat) => seat.seenAt >= seenSince).length;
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
    async countHostedLobbies({ accountId, seenSince, createdSince }) {
      const hosted = [...lobbies.values()].filter((record) => record.hostAccountId === accountId);
      return {
        open: hosted.filter((record) => record.status === "open" && freshSeats(record, seenSince) > 0).length,
        recent: hosted.filter((record) => record.createdAt >= createdSince).length,
      };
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
    expect((await create(guest, at(3))).lobbyId).not.toBe(first.lobbyId);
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

  it("gives a joining guest a colour that can't be confused with one already taken", async () => {
    const { service } = setup();
    const { lobbyId } = await service.create({ account: host, now: at(0) });
    const lobby = await service.join({ lobbyId, account: account("guest", { avatarColor: "coral" }), now: at(1) });
    const guestSeat = lobby.seats.find((seat) => seat.isYou);
    expect(guestSeat.color).not.toBe("coral");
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

    // The list is shared for a few seconds and a game's liveness for 30 s.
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

  it("caps how many lobbies one account can keep open", async () => {
    const { service } = setup();
    for (const second of [0, 1, 2]) await service.create({ account: host, options: { visibility: "public" }, now: at(second) });
    await expect(service.create({ account: host, now: at(3) })).rejects.toMatchObject({ code: "TOO_MANY_LOBBIES", status: 429 });
    // Abandoned ones stop counting once their seats lapse.
    const later = new Date(at(2).getTime() + LOBBY_SEAT_TIMEOUT_MS + 1000);
    await expect(service.create({ account: host, now: later })).resolves.toMatchObject({ lobby: { status: "open" } });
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
