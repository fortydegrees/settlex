import { afterEach, expect, it, vi } from "vitest";
import { readResourceDisplay, saveResourceDisplay } from "../resourceDisplay";

afterEach(() => vi.unstubAllGlobals());

it("defaults to icons and restores either saved display", () => {
  const entries = new Map();
  vi.stubGlobal("window", {
    localStorage: {
      getItem: key => entries.get(key) ?? null,
      setItem: (key, value) => entries.set(key, value),
      removeItem: key => entries.delete(key),
    },
  });
  expect(readResourceDisplay()).toBe("icons");
  saveResourceDisplay("cards");
  expect(readResourceDisplay()).toBe("cards");
  saveResourceDisplay("icons");
  expect(readResourceDisplay()).toBe("icons");
});

it("falls back to icons when storage is blocked", () => {
  vi.stubGlobal("window", {
    get localStorage() { throw new Error("Storage is unavailable"); },
  });
  expect(() => saveResourceDisplay("cards")).not.toThrow();
  expect(readResourceDisplay()).toBe("icons");
});
