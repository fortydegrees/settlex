import { describe, expect, it, vi } from "vitest";
import { clearReleasedDuel, recoverInterruptedDuel } from "../interruptedDuel.js";
import { getInterruptedDuelStatus } from "../../../../../server/lifecycle/interruptedDuelStatus.js";
import { createMatchLeaveRoute } from "../../../../api/matches/leave/handler.js";

import { getCredentialsStorageKey, readLastActiveMatch, writeLastActiveMatch } from "../../session/activeMatchStorage.js";
import { readBrowserStorage, writeBrowserStorage } from "../../../../../lib/client/browserStorage.js";

const seat = { matchID: "duel", playerID: "0", accountId: "ada", credentials: "secret" };
const players = {
  0: { id: 0, name: "Ada", credentials: "secret", data: { accountId: "ada", participantType: "human" } },
  1: { id: 1, data: { accountId: "bob", participantType: "human" } },
};
const serverFor = (metadata) => ({
  db: { fetch: vi.fn(async () => ({ metadata })) },
  auth: { authenticateCredentials: vi.fn(async ({ credentials, metadata, playerID }) =>
    metadata.players[playerID]?.credentials === credentials) },
});

function routeFor(server, leaveMatchForAccount = vi.fn()) {
  const withMatchMutationLock = vi.fn(({ run }) => run());
  const handler = createMatchLeaveRoute({
    withMatchMutationLock, leaveMatchForAccount,
    getSessionAccount: async () => ({ account: { id: "ada" } }),
    readInterruptedDuelStatus: args => getInterruptedDuelStatus(server, args),
  });
  return {
    withMatchMutationLock,
    request: async (checkOnly, overrides = {}) => {
      const res = await handler(new Request("http://localhost/api/matches/leave", {
        method: "PUT", body: JSON.stringify({ ...seat, checkOnly, ...overrides }),
      }));
      const data = await res.json();
      if (!res.ok) throw Object.assign(new Error(data.error), { status: res.status });
      return data;
    },
  };
}

describe("interrupted duel recovery", () => {
  it("recovers a lost leave acknowledgement with a read-only check under the match lock", async () => {
    const server = serverFor({ players });
    const leave = vi.fn(async () => {
      server.db.fetch.mockResolvedValue({ metadata: undefined });
      throw new Error("lost response");
    });
    const route = routeFor(server, leave);
    await expect(recoverInterruptedDuel({ seat, request: route.request })).resolves.toBe("released");
    expect(leave).toHaveBeenCalledTimes(1);
    expect(route.withMatchMutationLock.mock.calls.map(([call]) => call.matchID)).toEqual(["duel", "duel"]);
  });

  it("preserves a refilled duel and authenticates the exact original seat", async () => {
    const server = serverFor({ players: { ...players,
      1: { ...players[1], name: "Bob", credentials: "other" },
    } });
    const leave = vi.fn();
    const { request } = routeFor(server, leave);
    await expect(recoverInterruptedDuel({ seat, request })).resolves.toBe("filled");
    expect(leave).not.toHaveBeenCalled();
    await expect(request(false, { credentials: "obsolete" })).rejects.toMatchObject({ status: 403 });
    await expect(request(false, { playerID: "1" })).rejects.toMatchObject({ status: 403 });
    await expect(request(false, { accountId: "someone-else" })).rejects.toMatchObject({ status: 403 });
    expect(leave).not.toHaveBeenCalled();
  });

  it("recognizes an empty seat with retained identity data and never releases another occupant", async () => {
    const server = serverFor({ players: {
      0: { id: 0, data: players[0].data },
      1: { ...players[1], name: "Bob" },
    } });
    const leave = vi.fn();
    const { request } = routeFor(server, leave);
    expect(await request(false)).toMatchObject({ status: "released" });
    server.db.fetch.mockResolvedValue({ metadata: { players: {
      0: { ...players[0], data: { accountId: "someone-else", participantType: "human" } },
      1: players[1],
    } } });
    expect(await request(false)).toMatchObject({ status: "released" });
    expect(leave).not.toHaveBeenCalled();
  });

  it("checks without leaving, then retries and releases exactly once", async () => {
    const server = serverFor({ players });
    const leave = vi.fn(async () => {
      server.db.fetch.mockResolvedValue({ metadata: undefined });
      return { matchID: seat.matchID, playerID: seat.playerID, left: true };
    });
    const { request } = routeFor(server, leave);
    expect(await request(true)).toMatchObject({ status: "waiting" });
    expect(leave).not.toHaveBeenCalled();
    await expect(recoverInterruptedDuel({ seat, request })).resolves.toBe("released");
    await expect(recoverInterruptedDuel({ seat, request })).resolves.toBe("released");
    expect(leave).toHaveBeenCalledTimes(1);
  });

  it("fails closed for incomplete metadata and suppressed stale success", async () => {
    const server = serverFor({ players });
    server.db.fetch.mockResolvedValue({});
    const leave = vi.fn();
    const { request } = routeFor(server, leave);
    await expect(recoverInterruptedDuel({ seat, request })).rejects.toMatchObject({ status: 503 });
    expect(leave).not.toHaveBeenCalled();
    await expect(recoverInterruptedDuel({ seat, isCurrent: () => false,
      request: async () => ({ matchID: seat.matchID, playerID: seat.playerID, status: "released" }),
    })).resolves.toBe(null);
  });

  it("cleans only the released credential and its matching active record", () => {
    const entries = new Map();
    const storage = {
      getItem: key => entries.get(key) ?? null,
      setItem: (key, value) => entries.set(key, value),
      removeItem: key => entries.delete(key),
    };
    const key = getCredentialsStorageKey(seat);
    writeLastActiveMatch(storage, seat);
    writeBrowserStorage(storage, key, "replacement");
    clearReleasedDuel(storage, seat);
    expect(readBrowserStorage(storage, key)).toBe("replacement");
    expect(readLastActiveMatch(storage)).toMatchObject({ matchID: seat.matchID });
    writeBrowserStorage(storage, key, seat.credentials);
    writeLastActiveMatch(storage, { matchID: "other", playerID: "0" });
    clearReleasedDuel(storage, seat);
    expect(readBrowserStorage(storage, key)).toBeNull();
    expect(readLastActiveMatch(storage)).toMatchObject({ matchID: "other" });
    writeLastActiveMatch(storage, seat);
    clearReleasedDuel(storage, seat);
    expect(readLastActiveMatch(storage)).toBeNull();
  });

  it.each([new TypeError("offline"), Object.assign(new Error(), {status: 503}), new DOMException("Timed out", "TimeoutError")])(
    "reconciles ambiguous mutations without submitting a second leave", async error => {
      const result = { matchID: seat.matchID, playerID: seat.playerID, status: "waiting" };
      const request = vi.fn().mockRejectedValueOnce(error).mockResolvedValueOnce(result);
      await expect(recoverInterruptedDuel({ seat, request })).resolves.toBe("waiting");
      expect(request.mock.calls).toEqual([[false], [true]]);
    }
  );

  it("keeps the seat when proof is malformed or unavailable and suppresses stale reconciliation", async () => {
    const request = vi.fn().mockResolvedValue({ matchID: "different", playerID: "0", status: "released" });
    await expect(recoverInterruptedDuel({ seat, request })).rejects.toThrow();
    expect(request.mock.calls).toEqual([[false], [true]]);
    request.mockClear().mockRejectedValue(new Error("offline"));
    await expect(recoverInterruptedDuel({ seat, request, isCurrent: () => false })).resolves.toBe(null);
    expect(request).toHaveBeenCalledTimes(1);
  });
});
