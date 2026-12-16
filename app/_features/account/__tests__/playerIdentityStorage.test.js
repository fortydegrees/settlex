import { describe, expect, it } from "vitest";
import {
  buildSuggestedPlayerIdentity,
  clearStoredPlayerIdentity,
} from "../playerIdentityStorage";

const createStorage = () => {
  const store = new Map();
  return {
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(key, String(value));
    },
    removeItem(key) {
      store.delete(key);
    },
  };
};

describe("playerIdentityStorage", () => {
  it("builds a suggested player identity from deterministic generators", () => {
    expect(
      buildSuggestedPlayerIdentity({
        buildUsername: () => "GoldenPort7K",
        pickEmoji: () => "🥳",
        pickColor: () => "white",
      })
    ).toEqual({
      name: "GoldenPort7K",
      emoji: "🥳",
      color: "white",
    });
  });

  it("clears old and migrated lobby profiles without removing seat credentials", () => {
    const storage = createStorage();
    storage.setItem("settlehex:lobby:playerName", "Ada");
    storage.setItem("catana:lobby:playerEmoji", "🤠");
    storage.setItem("settlehex:storage-imported:lobby:playerColor", "blue");
    storage.setItem("settlehex:lobby:credentials:match:1", "seat");

    clearStoredPlayerIdentity(storage);

    for (const field of ["playerName", "playerEmoji", "playerColor"]) {
      expect(storage.getItem(`settlehex:lobby:${field}`)).toBeNull();
      expect(storage.getItem(`catana:lobby:${field}`)).toBeNull();
      expect(storage.getItem(`settlehex:storage-imported:lobby:${field}`)).toBeNull();
    }
    expect(storage.getItem("settlehex:lobby:credentials:match:1")).toBe("seat");
  });

  it("still clears every field if the browser refuses to save deletion markers", () => {
    const storage = createStorage();
    storage.setItem("settlehex:lobby:playerName", "Ada");
    storage.setItem("settlehex:lobby:playerEmoji", "🤠");
    storage.setItem("settlehex:lobby:playerColor", "blue");
    storage.setItem = () => { throw new Error("quota"); };

    clearStoredPlayerIdentity(storage);

    expect(storage.getItem("settlehex:lobby:playerName")).toBeNull();
    expect(storage.getItem("settlehex:lobby:playerEmoji")).toBeNull();
    expect(storage.getItem("settlehex:lobby:playerColor")).toBeNull();
  });
});
