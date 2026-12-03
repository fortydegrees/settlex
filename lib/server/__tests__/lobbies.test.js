import { describe, expect, it } from "vitest";
import {
  createLobbyForAccount,
  joinLobbyForAccount,
  leaveLobbyForAccount,
  listPublicLobbies,
  readLobbyCreateOptions,
  startLobbyForAccount,
  touchLobbyHostForAccount,
} from "../matches/lobbies.js";
import {
  LOBBY_HOST_TIMEOUT_MS,
  LOBBY_LISTING_HOST_WINDOW_MS,
  LOBBY_STATUS,
  resolveLobbyState,
} from "../../shared/matchLobby.js";

// An in-memory stand-in for boardgame.io's lobby API with the behaviour the
// lobby relies on: seats, credentials, unlisted matches, `update` replacing a
// seat's data, and the match being wiped when its last seat leaves.
function createFakeLobbyServer() {
  const matches = new Map();
  let nextId = 1;

  const clientView = (matchID) => {
    const metadata = matches.get(matchID);
    if (!metadata) throw Object.assign(new Error("Match not found"), { status: 404 });
    return {
      ...structuredClone(metadata),
      matchID,
      players: Object.values(metadata.players).map(({ credentials, ...rest }) => structuredClone(rest)),
    };
  };
  const authorize = (matchID, playerID, credentials) => {
    const seat = matches.get(matchID)?.players[playerID];
    if (!seat || !seat.credentials || seat.credentials !== credentials) {
      throw Object.assign(new Error("Invalid credentials"), { status: 403 });
    }
    return seat;
  };

  const join = async ({ account, matchID, playerID }) => {
    const seat = matches.get(matchID)?.players[playerID];
    if (!seat) throw Object.assign(new Error("Match not found"), { status: 404 });
    if (seat.name) throw Object.assign(new Error("Seat taken"), { status: 409 });
    seat.name = account.currentUsername;
    seat.credentials = `cred-${matchID}-${playerID}`;
    seat.data = { participantType: "human", accountId: account.id, avatarSnapshot: { emoji: "🙂", color: "royal" } };
    return { playerCredentials: seat.credentials };
  };

  return {
    matches,
    getLiveMatch: async ({ matchID }) => clientView(matchID),
    join,
    createMatch: async ({ account, numPlayers, creatorSeatId, unlisted, setupData }) => {
      const matchID = `m${nextId++}`;
      const players = {};
      for (let id = 0; id < numPlayers; id += 1) players[id] = { id };
      matches.set(matchID, { setupData: structuredClone(setupData), unlisted: Boolean(unlisted), players });
      const joined = await join({ account, matchID, playerID: creatorSeatId });
      return { matchID, playerID: creatorSeatId, playerCredentials: joined.playerCredentials };
    },
    leave: async ({ matchID, playerID, credentials }) => {
      const seat = authorize(matchID, playerID, credentials);
      delete seat.name;
      delete seat.data;
      delete seat.credentials;
      if (Object.values(matches.get(matchID).players).every((player) => !player.name)) {
        matches.delete(matchID);
      }
    },
    update: async ({ matchID, playerID, credentials, data }) => {
      authorize(matchID, playerID, credentials);
      matches.get(matchID).players[playerID].data = data;
    },
    list: async () => [...matches.entries()]
      .filter(([, metadata]) => !metadata.unlisted)
      .map(([matchID]) => clientView(matchID)),
  };
}

const host = { id: "acct_host", currentUsername: "Ada" };
const friend = { id: "acct_friend", currentUsername: "Grace" };
const stranger = { id: "acct_stranger", currentUsername: "Linus" };
const T0 = new Date("2026-12-03T10:00:00.000Z");
const later = (ms) => new Date(T0.getTime() + ms);

const setup = async ({ visibility = "private", hostSeat = "1" } = {}) => {
  const server = createFakeLobbyServer();
  const created = await createLobbyForAccount({
    account: host,
    options: { visibility },
    pickHostSeat: () => hostSeat,
    now: T0,
    createMatchForAccount: server.createMatch,
  });
  const deps = {
    getLiveMatch: server.getLiveMatch,
    joinMatchForAccount: server.join,
    leaveMatchForAccount: server.leave,
    updateMatchPlayerData: server.update,
  };
  const stateAt = async (now = T0) =>
    resolveLobbyState(await server.getLiveMatch({ matchID: created.matchID }), { now });
  return { server, created, deps, stateAt };
};

describe("custom game lobbies", () => {
  it("creates a lobby with the host seated and waiting for players", async () => {
    const { created, stateAt } = await setup();
    expect(created.lobbyUrl).toBe(`/g/${created.matchID}`);
    const state = await stateAt();
    expect(state.status).toBe(LOBBY_STATUS.OPEN);
    expect(state.hostSeatId).toBe("1");
    expect(state.openSeatIds).toEqual(["0"]);
    expect(state.seats.find((seat) => seat.isHost)).toMatchObject({ occupied: true, name: "Ada" });
  });

  it("only accepts the options the duel ruleset supports", () => {
    expect(readLobbyCreateOptions({}).visibility).toBe("private");
    expect(readLobbyCreateOptions({ visibility: "public", boardSourceId: "duel-fair-freeform-v1" }))
      .toMatchObject({ visibility: "public", boardSourceId: "duel-fair-freeform-v1" });
    expect(() => readLobbyCreateOptions({ visibility: "secret" })).toThrow(/visibility/);
    expect(() => readLobbyCreateOptions({ boardSourceId: "generated-random-v1" })).toThrow(/board/);
    expect(() => readLobbyCreateOptions({ modeId: "standard-4p" })).toThrow(/mode/);
    expect(() => readLobbyCreateOptions({ matchKind: "lobby" })).toThrow(/Unsupported/);
  });

  it("lets a friend join the open seat, which fills the lobby", async () => {
    const { created, deps, stateAt } = await setup();
    const joined = await joinLobbyForAccount({ ...deps, account: friend, matchID: created.matchID, now: T0 });
    expect(joined).toMatchObject({ playerID: "0", playerCredentials: expect.any(String) });
    expect((await stateAt()).status).toBe(LOBBY_STATUS.FULL);

    await expect(joinLobbyForAccount({ ...deps, account: friend, matchID: created.matchID, now: T0 }))
      .rejects.toMatchObject({ status: 409, code: "ACCOUNT_ALREADY_SEATED" });
    await expect(joinLobbyForAccount({ ...deps, account: stranger, matchID: created.matchID, now: T0 }))
      .rejects.toMatchObject({ status: 409, code: "LOBBY_FULL" });
  });

  it("frees the seat when a guest leaves, and the lobby reopens", async () => {
    const { created, deps, stateAt } = await setup();
    const joined = await joinLobbyForAccount({ ...deps, account: friend, matchID: created.matchID, now: T0 });
    await leaveLobbyForAccount({
      ...deps, account: friend, matchID: created.matchID, playerID: joined.playerID, credentials: joined.playerCredentials, now: T0,
    });
    const state = await stateAt();
    expect(state.status).toBe(LOBBY_STATUS.OPEN);
    expect(state.openSeatIds).toEqual(["0"]);
  });

  it("closes the lobby for everyone when the host leaves", async () => {
    const { server, created, deps, stateAt } = await setup();
    const joined = await joinLobbyForAccount({ ...deps, account: friend, matchID: created.matchID, now: T0 });
    const left = await leaveLobbyForAccount({
      ...deps, account: host, matchID: created.matchID, playerID: created.playerID, credentials: created.playerCredentials, now: T0,
    });
    expect(left.closedLobby).toBe(true);
    expect(await stateAt()).toMatchObject({ status: LOBBY_STATUS.CLOSED, reason: "host-left" });
    await expect(joinLobbyForAccount({ ...deps, account: stranger, matchID: created.matchID, now: T0 }))
      .rejects.toMatchObject({ status: 410 });

    // The guest's own leave empties the match, which boardgame.io then wipes.
    await leaveLobbyForAccount({
      ...deps, account: friend, matchID: created.matchID, playerID: joined.playerID, credentials: joined.playerCredentials, now: T0,
    });
    expect(server.matches.has(created.matchID)).toBe(false);
  });

  it("lets only the host start, and only once every seat is filled", async () => {
    const { created, deps, stateAt } = await setup();
    const hostSeat = { matchID: created.matchID, playerID: created.playerID, credentials: created.playerCredentials };

    await expect(startLobbyForAccount({ ...deps, ...hostSeat, account: host, now: T0 }))
      .rejects.toMatchObject({ status: 409, code: "LOBBY_NOT_FULL" });

    const joined = await joinLobbyForAccount({ ...deps, account: friend, matchID: created.matchID, now: T0 });
    await expect(startLobbyForAccount({
      ...deps, account: friend, matchID: created.matchID, playerID: joined.playerID, credentials: joined.playerCredentials, now: T0,
    })).rejects.toMatchObject({ status: 403, code: "NOT_HOST" });
    await expect(startLobbyForAccount({ ...deps, ...hostSeat, credentials: "forged", account: host, now: T0 }))
      .rejects.toMatchObject({ status: 403 });

    const started = await startLobbyForAccount({ ...deps, ...hostSeat, account: host, now: later(5000) });
    expect(started).toMatchObject({ started: true, startedAt: later(5000).toISOString() });
    const state = await stateAt(later(5000));
    expect(state.status).toBe(LOBBY_STATUS.STARTED);
    // The host's identity on the seat survives the lobby write.
    expect(state.seats.find((seat) => seat.isHost)).toMatchObject({ name: "Ada", accountId: "acct_host" });

    await expect(joinLobbyForAccount({ ...deps, account: stranger, matchID: created.matchID, now: T0 }))
      .rejects.toMatchObject({ status: 409, code: "LOBBY_STARTED" });
    await expect(leaveLobbyForAccount({
      ...deps, account: friend, matchID: created.matchID, playerID: joined.playerID, credentials: joined.playerCredentials, now: T0,
    })).rejects.toMatchObject({ status: 409, code: "LOBBY_STARTED" });
  });

  it("closes a lobby whose host has gone quiet, until a heartbeat keeps it open", async () => {
    const { created, deps, stateAt } = await setup();
    expect((await stateAt(later(LOBBY_HOST_TIMEOUT_MS))).status).toBe(LOBBY_STATUS.CLOSED);

    await touchLobbyHostForAccount({
      ...deps, account: host, matchID: created.matchID, playerID: created.playerID, credentials: created.playerCredentials,
      now: later(LOBBY_HOST_TIMEOUT_MS - 1000),
    });
    expect((await stateAt(later(LOBBY_HOST_TIMEOUT_MS))).status).toBe(LOBBY_STATUS.OPEN);
  });

  it("keeps private lobbies out of the public list and lists public ones while their host is present", async () => {
    const server = createFakeLobbyServer();
    const make = (visibility) => createLobbyForAccount({
      account: host, options: { visibility }, pickHostSeat: () => "0", now: T0, createMatchForAccount: server.createMatch,
    });
    const privateLobby = await make("private");
    const publicLobby = await make("public");
    const list = (now) => listPublicLobbies({ now, listMatches: server.list });

    const listed = await list(later(1000));
    expect(listed.open.map((lobby) => lobby.matchID)).toEqual([publicLobby.matchID]);
    expect(listed.open[0]).toMatchObject({ openSeatCount: 1, seats: expect.any(Array) });
    expect(JSON.stringify(listed)).not.toContain(privateLobby.matchID);
    expect(JSON.stringify(listed)).not.toContain("cred-");

    // A host who has left the page drops out of the list well before closing.
    expect((await list(later(LOBBY_LISTING_HOST_WINDOW_MS))).open).toEqual([]);

    // Started public lobbies are listed as live games to spectate.
    const deps = { getLiveMatch: server.getLiveMatch, joinMatchForAccount: server.join, updateMatchPlayerData: server.update };
    await joinLobbyForAccount({ ...deps, account: friend, matchID: publicLobby.matchID, now: later(1000) });
    await startLobbyForAccount({
      ...deps, account: host, matchID: publicLobby.matchID, playerID: publicLobby.playerID,
      credentials: publicLobby.playerCredentials, now: later(2000),
    });
    const afterStart = await list(later(LOBBY_HOST_TIMEOUT_MS * 2));
    expect(afterStart.open).toEqual([]);
    expect(afterStart.live.map((lobby) => lobby.matchID)).toEqual([publicLobby.matchID]);
  });
});
