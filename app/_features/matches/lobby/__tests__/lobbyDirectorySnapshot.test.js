import { describe, expect, it, vi } from "vitest";

async function freshCache() {
  vi.resetModules();
  return import("../lobbyDirectorySnapshot");
}

describe("returning to the lobby directory", () => {
  it("distinguishes a cold tab from a confirmed empty directory", async () => {
    const cache = await freshCache();
    expect(cache.directoryForReturn("host")).toBeNull();
    const empty = { mine: [], open: [], live: [] };
    cache.rememberDirectory(empty, "host");
    expect(cache.directoryForReturn("host")).toEqual(empty);
  });

  it("keeps other rooms visible and excludes the departing room from a preview", async () => {
    const cache = await freshCache();
    const mine = [{ id: "private" }], open = [{ id: "host" }, { id: "other" }], live = [{ id: "game" }];
    cache.rememberDirectory({ mine, open, live }, "owner");
    expect(cache.directoryForReturn("owner", "private")).toEqual({ mine: [], open, live });
    expect(cache.directoryForReturn("owner", "host")).toEqual({ mine, open: [open[1]], live });
    expect(cache.directoryForReturn("owner")).toEqual({ mine, open, live });
    for (const viewer of [null, "another"]) {
      expect(cache.directoryForReturn(viewer)).toEqual({ mine: [], open, live });
    }
  });
});
