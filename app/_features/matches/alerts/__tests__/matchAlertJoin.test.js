import { afterEach, describe, expect, it, vi } from "vitest";

import {
  joinAlertMatch,
  resolveAlertMatch,
} from "../matchAlertJoin.js";
import {
  ACTIVE_MATCH_STORAGE_KEY,
  getCredentialsStorageKey,
} from "../../session/activeMatchStorage.js";

const validWaitingMatch = {
  matchID: "match_1",
  gameName: "catan",
  metadata: {
    setupData: { modeId: "duel", isPrivate: false },
  },
  players: {
    0: {
      id: 0,
      name: "Zak",
      data: {
        participantType: "human",
        accountId: "acct_zak",
        usernameSnapshot: "Zak",
      },
    },
    1: { id: 1, name: "" },
  },
};

const jsonResponse = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

const createStorage = (initial = {}) => {
  const values = new Map(Object.entries(initial));
  return {
    getItem: vi.fn((key) => values.get(key) ?? null),
    setItem: vi.fn((key, value) => values.set(key, value)),
    removeItem: vi.fn((key) => values.delete(key)),
  };
};

describe("resolveAlertMatch", () => {
  it("uses the occupied seat’s public avatar, even when a vacant seat retains its last identity", async () => {
    const match = structuredClone(validWaitingMatch);
    match.players[0].data.avatarSnapshot = { emoji: "🦊", color: "white", privateField: true };
    match.players[1].data = { emoji: "🦁", color: "red" };
    const resolved = await resolveAlertMatch({ matchID: "match_1", fetchImpl: async () => jsonResponse(match) });
    expect(resolved.seekerAvatar).toEqual({ emoji: "🦊", color: "white" });

    match.players[1].name = "Seated";
    const stale = await resolveAlertMatch({ matchID: "match_1", fetchImpl: async () => jsonResponse(match) });
    expect(stale.status).toBe("stale");
    expect(stale.seekerAvatar).toBeUndefined();
  });

  it("returns the live seeker and open seat for a public human duel", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(validWaitingMatch));

    await expect(
      resolveAlertMatch({ matchID: "match_1", fetchImpl })
    ).resolves.toEqual({
      status: "open",
      seekerName: "Zak",
      match: {
        ...validWaitingMatch,
        setupData: { modeId: "duel", isPrivate: false },
        players: [
          validWaitingMatch.players[0],
          validWaitingMatch.players[1],
        ],
        openSeat: validWaitingMatch.players[1],
      },
    });
    expect(fetchImpl).toHaveBeenCalledWith("/api/matches/match_1", {
      cache: "no-store",
    });
  });

  it.each([404, 410])("treats a deleted table (%s) as stale", async (status) => {
    await expect(
      resolveAlertMatch({
        matchID: "match_1",
        fetchImpl: vi.fn().mockResolvedValue(jsonResponse({}, status)),
      })
    ).resolves.toEqual({ status: "stale", match: null, seekerName: null });
  });

  it("offers a seat vacated by a previous player", async () => {
    const vacatedSeat = { id: 1, data: { participantType: "human", usernameSnapshot: "Previous player" } };
    const match = { ...validWaitingMatch, players: [validWaitingMatch.players[0], vacatedSeat] };
    const result = await resolveAlertMatch({ matchID: match.matchID, fetchImpl: async () => jsonResponse(match) });
    expect(result).toMatchObject({ status: "open", seekerName: "Zak", match: { openSeat: vacatedSeat } });
  });

  it.each([
    [
      "filled",
      {
        players: {
          0: validWaitingMatch.players[0],
          1: {
            id: 1,
            name: "Ada",
            data: { participantType: "human", accountId: "acct_ada" },
          },
        },
      },
    ],
    ["cancelled", { status: "cancelled" }],
    ["canceled", { canceled: true }],
    ["private", { metadata: { setupData: { modeId: "duel", isPrivate: true } } }],
    [
      "friend challenge",
      { metadata: { setupData: { modeId: "duel", matchKind: "friend_challenge" } } },
    ],
    [
      "bot",
      {
        players: {
          0: {
            id: 0,
            name: "Puffer",
            data: { participantType: "bot", bot: "puffer" },
          },
          1: validWaitingMatch.players[1],
        },
      },
    ],
    ["wrong mode", { metadata: { setupData: { modeId: "standard-3p" } } }],
    ["game over", { gameover: { winner: "0" } }],
    [
      "ownerless",
      {
        players: {
          0: { id: 0, name: "" },
          1: { id: 1, name: "" },
        },
      },
    ],
  ])("treats a %s table as stale", async (_label, overrides) => {
    const match = { ...validWaitingMatch, ...overrides };

    await expect(
      resolveAlertMatch({
        matchID: "match_1",
        fetchImpl: vi.fn().mockResolvedValue(jsonResponse(match)),
      })
    ).resolves.toEqual({ status: "stale", match: null, seekerName: null });
  });

  it.each([
    ["server failure", vi.fn().mockResolvedValue(jsonResponse({}, 500))],
    ["network failure", vi.fn().mockRejectedValue(new Error("offline"))],
  ])("returns error for a %s", async (_label, fetchImpl) => {
    await expect(
      resolveAlertMatch({ matchID: "match_1", fetchImpl })
    ).resolves.toEqual({ status: "error", match: null, seekerName: null });
  });
});

describe("joinAlertMatch", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("can join using the route's cookie when local storage access is denied", async () => {
    vi.stubGlobal("window", {
      get localStorage() { throw new DOMException("Blocked", "SecurityError"); },
    });
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(jsonResponse(validWaitingMatch))
      .mockResolvedValueOnce(jsonResponse({ playerCredentials: "secret" }));

    await expect(joinAlertMatch({ matchID: "match_1", fetchImpl })).resolves.toEqual({
      status: "joined", matchID: "match_1", playerID: "1",
    });
  });

  it("does not leave or join when storage prevents verifying the current bot seat", async () => {
    vi.stubGlobal("window", {
      get localStorage() { throw new DOMException("Blocked", "SecurityError"); },
    });
    const fetchImpl = vi.fn().mockResolvedValueOnce(jsonResponse(validWaitingMatch));

    await expect(joinAlertMatch({
      matchID: "match_1", fetchImpl, currentGame: { matchID: "bot_1", opponentType: "bot" },
    })).resolves.toMatchObject({ status: "error" });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl).toHaveBeenCalledWith("/api/matches/match_1", { cache: "no-store" });
  });

  it("keeps a guest in their bot game when a ranked notification is opened", async () => {
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(jsonResponse({ ...validWaitingMatch, metadata: { setupData: { modeId: "duel", matchKind: "public" } } }))
      .mockResolvedValueOnce(jsonResponse({ account: { status: "guest" } }));
    const result = await joinAlertMatch({ matchID: "match_1", currentGame: { matchID: "bot", opponentType: "bot" }, fetchImpl });
    expect(result.status).toBe("accountRequired");
    expect(fetchImpl.mock.calls.map(([url]) => url)).toEqual(["/api/matches/match_1", "/api/account/me"]);
  });

  it("re-checks, leaves Puffer with the stored credential, joins, and persists the new seat", async () => {
    const activeBotMatch = {
      matchID: "bot_1",
      playerID: "0",
      savedAtMs: 1,
    };
    const oldCredentialKey = getCredentialsStorageKey(activeBotMatch);
    const storage = createStorage({
      [ACTIVE_MATCH_STORAGE_KEY]: JSON.stringify(activeBotMatch),
      [oldCredentialKey]: "puffer-secret",
    });
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(validWaitingMatch))
      .mockResolvedValueOnce(jsonResponse({ left: true }))
      .mockResolvedValueOnce(
        jsonResponse({ playerID: "1", playerCredentials: "joined-secret" })
      );

    await expect(
      joinAlertMatch({
        matchID: "match_1",
        currentGame: { matchID: "bot_1", opponentType: "bot" },
        storage,
        fetchImpl,
      })
    ).resolves.toEqual({
      status: "joined",
      matchID: "match_1",
      playerID: "1",
    });
    expect(fetchImpl.mock.calls.map(([url]) => url)).toEqual([
      "/api/matches/match_1",
      "/api/matches/leave",
      "/api/matches/join",
    ]);
    expect(JSON.parse(fetchImpl.mock.calls[1][1].body)).toEqual({
      matchID: "bot_1",
      playerID: "0",
      credentials: "puffer-secret",
    });
    expect(JSON.parse(fetchImpl.mock.calls[2][1].body)).toEqual({
      matchID: "match_1",
      playerID: "1",
      participantType: "human",
    });
    expect(storage.removeItem).toHaveBeenCalledWith(oldCredentialKey);
    expect(storage.setItem).toHaveBeenCalledWith(
      getCredentialsStorageKey({ matchID: "match_1", playerID: "1" }),
      "joined-secret"
    );
    expect(JSON.parse(storage.setItem.mock.calls.at(-1)[1])).toMatchObject({
      matchID: "match_1",
      playerID: "1",
    });
  });

  it("stops before join when leaving the active Puffer match fails", async () => {
    const activeBotMatch = { matchID: "bot_1", playerID: "0", savedAtMs: 1 };
    const storage = createStorage({
      [ACTIVE_MATCH_STORAGE_KEY]: JSON.stringify(activeBotMatch),
      [getCredentialsStorageKey(activeBotMatch)]: "puffer-secret",
    });
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(validWaitingMatch))
      .mockResolvedValueOnce(jsonResponse({ error: "leave failed" }, 500));

    await expect(
      joinAlertMatch({
        matchID: "match_1",
        currentGame: { matchID: "bot_1", opponentType: "bot" },
        storage,
        fetchImpl,
      })
    ).resolves.toEqual({ status: "error", matchID: null, playerID: null });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("continues to the human join when post-leave local cleanup fails", async () => {
    const activeBotMatch = {
      matchID: "bot_1",
      playerID: "0",
      savedAtMs: 1,
    };
    const oldCredentialKey = getCredentialsStorageKey(activeBotMatch);
    const storage = createStorage({
      [ACTIVE_MATCH_STORAGE_KEY]: JSON.stringify(activeBotMatch),
      [oldCredentialKey]: "puffer-secret",
    });
    storage.removeItem.mockImplementation(() => {
      throw new Error("storage disabled");
    });
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(validWaitingMatch))
      .mockResolvedValueOnce(jsonResponse({ left: true }))
      .mockResolvedValueOnce(
        jsonResponse({ playerID: "1", playerCredentials: "joined-secret" })
      );

    await expect(
      joinAlertMatch({
        matchID: "match_1",
        currentGame: { matchID: "bot_1", opponentType: "bot" },
        storage,
        fetchImpl,
      })
    ).resolves.toEqual({
      status: "joined",
      matchID: "match_1",
      playerID: "1",
    });
    expect(fetchImpl.mock.calls.map(([url]) => url)).toEqual([
      "/api/matches/match_1",
      "/api/matches/leave",
      "/api/matches/join",
    ]);
    expect(storage.removeItem).toHaveBeenCalledWith(oldCredentialKey);
    expect(storage.removeItem).toHaveBeenCalledWith(ACTIVE_MATCH_STORAGE_KEY);
    expect(storage.setItem).toHaveBeenCalledWith(
      getCredentialsStorageKey({ matchID: "match_1", playerID: "1" }),
      "joined-secret"
    );
  });

  it("returns stale when the final join loses a 409 race", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(validWaitingMatch))
      .mockResolvedValueOnce(jsonResponse({}, 409));

    await expect(
      joinAlertMatch({
        matchID: "match_1",
        storage: createStorage(),
        fetchImpl,
      })
    ).resolves.toEqual({ status: "stale", matchID: null, playerID: null });
  });

  it("continues to the credential-cookie-backed route if local storage throws", async () => {
    const storage = createStorage();
    storage.setItem.mockImplementation(() => {
      throw new Error("storage disabled");
    });
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(validWaitingMatch))
      .mockResolvedValueOnce(
        jsonResponse({ playerID: "1", playerCredentials: "joined-secret" })
      );

    await expect(
      joinAlertMatch({ matchID: "match_1", storage, fetchImpl })
    ).resolves.toEqual({
      status: "joined",
      matchID: "match_1",
      playerID: "1",
    });
  });
});
