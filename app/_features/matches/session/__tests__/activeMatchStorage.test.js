import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ACTIVE_MATCH_STORAGE_KEY,
  clearLastActiveMatch,
  getCredentialsStorageKey,
  readLastActiveMatch,
  writeLastActiveMatch
} from "../activeMatchStorage";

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

afterEach(() => vi.unstubAllGlobals());

describe("activeMatchStorage", () => {
  it("skips recovery storage when the browser denies access to localStorage", () => {
    vi.stubGlobal("window", {
      get localStorage() { throw new DOMException("Blocked", "SecurityError"); },
    });
    expect(readLastActiveMatch()).toBeNull();
    expect(() => writeLastActiveMatch(undefined, { matchID: "abc", playerID: "1" })).not.toThrow();
    expect(() => clearLastActiveMatch()).not.toThrow();
  });

  it("builds the seat credential key", () => {
    expect(
      getCredentialsStorageKey({ matchID: "abc", playerID: "1" })
    ).toBe("settlehex:lobby:credentials:abc:1");
  });

  it("round-trips the last active match record", () => {
    const storage = createMemoryStorage();

    writeLastActiveMatch(storage, {
      matchID: "abc",
      playerID: "1",
      playerName: "Alice",
      savedAtMs: 123
    });

    expect(readLastActiveMatch(storage)).toEqual({
      matchID: "abc",
      playerID: "1",
      playerName: "Alice",
      savedAtMs: 123
    });
  });

  it("fails closed on malformed JSON", () => {
    const storage = createMemoryStorage({
      [ACTIVE_MATCH_STORAGE_KEY]: "{bad json"
    });

    expect(readLastActiveMatch(storage)).toBeNull();
  });

  it("clears the saved active match", () => {
    const storage = createMemoryStorage();

    writeLastActiveMatch(storage, { matchID: "abc", playerID: "1" });
    clearLastActiveMatch(storage);

    expect(readLastActiveMatch(storage)).toBeNull();
  });
});
