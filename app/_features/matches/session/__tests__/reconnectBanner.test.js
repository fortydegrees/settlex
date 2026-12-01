import { describe, expect, it, vi } from "vitest";
import { ACTIVE_MATCH_STORAGE_KEY } from "../activeMatchStorage";
import { resolveReconnectBannerCandidate } from "../reconnectBanner";

function createMemoryStorage(initialEntries = {}) {
  const entries = new Map(Object.entries(initialEntries));

  return {
    getItem(key) {
      return entries.has(key) ? entries.get(key) : null;
    },
    setItem(key, value) {
      entries.set(key, String(value));
    },
    removeItem(key) {
      entries.delete(key);
    }
  };
}

function seededStorageForMatch(matchID, playerID, playerName) {
  const storage = createMemoryStorage({
    [ACTIVE_MATCH_STORAGE_KEY]: JSON.stringify({
      matchID,
      playerID,
      playerName
    }),
    [`settlehex:lobby:credentials:${matchID}:${playerID}`]: "secret"
  });

  return storage;
}

function okJson(payload) {
  return {
    ok: true,
    async json() {
      return payload;
    }
  };
}

describe("resolveReconnectBannerCandidate", () => {
  it("returns null when no active match is saved", async () => {
    const result = await resolveReconnectBannerCandidate({
      pathname: "/",
      storage: createMemoryStorage(),
      fetchImpl: vi.fn()
    });

    expect(result).toBeNull();
  });

  it("returns null and clears stale state when the seat credentials key is missing", async () => {
    const storage = createMemoryStorage({
      [ACTIVE_MATCH_STORAGE_KEY]: JSON.stringify({
        matchID: "m1",
        playerID: "0"
      })
    });

    const result = await resolveReconnectBannerCandidate({
      pathname: "/",
      storage,
      fetchImpl: vi.fn()
    });

    expect(result).toBeNull();
    expect(storage.getItem(ACTIVE_MATCH_STORAGE_KEY)).toBeNull();
  });

  it("returns null on the active match page", async () => {
    const fetchImpl = vi.fn();
    const result = await resolveReconnectBannerCandidate({
      pathname: "/g/m1",
      storage: seededStorageForMatch("m1", "0"),
      fetchImpl
    });

    expect(result).toBeNull();
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("returns a banner candidate when storage and match validation succeed", async () => {
    const storage = seededStorageForMatch("m1", "0", "Alice");
    const fetchImpl = vi.fn().mockResolvedValue(
      okJson({
        matchID: "m1",
        players: [{ id: 0, name: "Alice" }, { id: 1, name: "Bren" }]
      })
    );

    const result = await resolveReconnectBannerCandidate({
      pathname: "/",
      storage,
      fetchImpl
    });

    expect(result).toEqual({
      matchID: "m1",
      playerID: "0",
      playerName: "Alice",
      href: "/g/m1"
    });
    expect(fetchImpl).toHaveBeenCalledWith("/api/matches/m1", {
      cache: "no-store"
    });
  });

  it("returns null and clears stale state when the lobby match is missing", async () => {
    const storage = seededStorageForMatch("m1", "0");
    const fetchImpl = vi.fn().mockResolvedValue({ ok: false, status: 404 });

    const result = await resolveReconnectBannerCandidate({
      pathname: "/",
      storage,
      fetchImpl
    });

    expect(result).toBeNull();
    expect(storage.getItem(ACTIVE_MATCH_STORAGE_KEY)).toBeNull();
  });

  it("returns null and clears stale state when the retained live match has ended", async () => {
    const storage = seededStorageForMatch("m1", "0", "Alice");
    const fetchImpl = vi.fn().mockResolvedValue(
      okJson({
        matchID: "m1",
        players: [{ id: 0, name: "Alice" }, { id: 1, name: "Bren" }],
        gameover: { winner: "1" }
      })
    );

    const result = await resolveReconnectBannerCandidate({
      pathname: "/",
      storage,
      fetchImpl
    });

    expect(result).toBeNull();
    expect(storage.getItem(ACTIVE_MATCH_STORAGE_KEY)).toBeNull();
  });

  it("returns null and clears stale state when the saved seat no longer exists", async () => {
    const storage = seededStorageForMatch("m1", "0");
    const fetchImpl = vi.fn().mockResolvedValue(
      okJson({
        matchID: "m1",
        players: [{ id: 1, name: "Bren" }]
      })
    );

    const result = await resolveReconnectBannerCandidate({
      pathname: "/",
      storage,
      fetchImpl
    });

    expect(result).toBeNull();
    expect(storage.getItem(ACTIVE_MATCH_STORAGE_KEY)).toBeNull();
  });

  it("suppresses pending friend challenges until both seats are occupied", async () => {
    const storage = seededStorageForMatch("m1", "0", "Alice");
    const fetchImpl = vi.fn().mockResolvedValue(
      okJson({
        matchID: "m1",
        players: [{ id: 0, name: "Alice" }, { id: 1, data: { usernameSnapshot: "Former invitee" } }],
        metadata: {
          setupData: {
            matchKind: "friend_challenge",
            friendChallenge: {
              inviterSeatId: "0",
              expiresAt: "2099-04-09T08:05:00.000Z"
            }
          }
        }
      })
    );

    const result = await resolveReconnectBannerCandidate({
      pathname: "/",
      storage,
      fetchImpl
    });

    expect(result).toBeNull();
    expect(storage.getItem(ACTIVE_MATCH_STORAGE_KEY)).not.toBeNull();
  });

  it("retires the saved seat when its name was cleared on departure", async () => {
    const storage = seededStorageForMatch("m1", "0", "Alice");
    const result = await resolveReconnectBannerCandidate({
      pathname: "/", storage,
      fetchImpl: async () => okJson({ matchID: "m1", players: [{ id: 0, data: { usernameSnapshot: "Alice" } }] }),
    });
    expect(result).toBeNull();
    expect(storage.getItem(ACTIVE_MATCH_STORAGE_KEY)).toBeNull();
  });

  it.each([true, false])("ignores an old lookup after another tab selects a new match (old match exists: %s)", async (exists) => {
    const storage = seededStorageForMatch("m1", "0", "Alice");
    const nextMatch = JSON.stringify({ matchID: "m2", playerID: "1", savedAtMs: 123 });
    const result = await resolveReconnectBannerCandidate({
      pathname: "/", storage,
      fetchImpl: async () => {
        storage.setItem(ACTIVE_MATCH_STORAGE_KEY, nextMatch);
        return exists ? okJson({ matchID: "m1", players: [{ id: 0, name: "Alice" }] }) : { ok: false, status: 404 };
      },
    });
    expect(result).toBeNull();
    expect(storage.getItem(ACTIVE_MATCH_STORAGE_KEY)).toBe(nextMatch);
  });

  it("keeps a recoverable seat when credential storage cannot be read", async () => {
    const backing = seededStorageForMatch("m1", "0", "Alice");
    const saved = backing.getItem(ACTIVE_MATCH_STORAGE_KEY);
    const storage = {
      ...backing,
      getItem(key) {
        if (key === "settlehex:lobby:credentials:m1:0") throw new Error("storage denied");
        return backing.getItem(key);
      }
    };
    const fetchImpl = vi.fn();

    await expect(resolveReconnectBannerCandidate({ pathname: "/", storage, fetchImpl })).resolves.toBeNull();
    expect(backing.getItem(ACTIVE_MATCH_STORAGE_KEY)).toBe(saved);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("keeps a saved seat when the active-record read is temporarily denied", async () => {
    const backing = seededStorageForMatch("m1", "0", "Alice");
    const saved = backing.getItem(ACTIVE_MATCH_STORAGE_KEY);
    const storage = { ...backing, getItem() { throw new Error("storage denied"); } };
    expect(await resolveReconnectBannerCandidate({ pathname: "/", storage })).toBeNull();
    expect(backing.getItem(ACTIVE_MATCH_STORAGE_KEY)).toBe(saved);
  });

  it.each([
    ["server error", { ok: false, status: 503 }],
    ["invalid JSON", { ok: true, json: async () => { throw new Error("invalid JSON"); } }],
    ["missing seat metadata", okJson({ matchID: "m1" })],
  ])("keeps a recoverable seat on %s", async (_name, response) => {
    const storage = seededStorageForMatch("m1", "0", "Alice");
    const saved = storage.getItem(ACTIVE_MATCH_STORAGE_KEY);
    expect(await resolveReconnectBannerCandidate({ pathname: "/", storage, fetchImpl: async () => response })).toBeNull();
    expect(storage.getItem(ACTIVE_MATCH_STORAGE_KEY)).toBe(saved);
  });

  it("suppresses the banner without clearing state on fetch errors", async () => {
    const storage = seededStorageForMatch("m1", "0");
    const fetchImpl = vi.fn().mockRejectedValue(new Error("network"));

    const result = await resolveReconnectBannerCandidate({
      pathname: "/",
      storage,
      fetchImpl
    });

    expect(result).toBeNull();
    expect(storage.getItem(ACTIVE_MATCH_STORAGE_KEY)).not.toBeNull();
  });
});
