import { InMemory } from "boardgame.io/src/server/db/inmemory";
import { describe, expect, it, vi } from "vitest";
import * as cleanup from "../archive/cleanupArchivedMatch.js";

describe("cleanupArchivedMatch", () => {
  it("removes every stored record of the match from boardgame.io's in-memory storage", async () => {
    const db = new InMemory();
    const initialState = { G: {}, ctx: {}, _stateID: 0 };
    db.createMatch("m1", { initialState, metadata: { players: {} } });
    db.setState("m1", { ...initialState, _stateID: 1 }, [{ _stateID: 0, action: {} }]);
    db.createMatch("kept", { initialState, metadata: { players: {} } });

    await cleanup.cleanupArchivedMatch({ matchID: "m1", serverDb: db });

    expect(
      db.fetch("m1", { state: true, metadata: true, log: true, initialState: true })
    ).toEqual({ state: undefined, metadata: undefined, log: [], initialState: undefined });
    expect(db.initial.has("m1")).toBe(false);
    expect(db.log.has("m1")).toBe(false);
    expect(db.fetch("kept", { initialState: true }).initialState).toEqual(initialState);
  });

  it("also releases history and manager state when the ordinary lobby wipes the last player's match", () => {
    const db = new InMemory();
    const onWipe = vi.fn();
    cleanup.installMatchWipeCleanup(db, onWipe);
    const initialState = { G: {}, ctx: {}, _stateID: 0 };
    db.createMatch("cancelled", { initialState, metadata: { players: {} } });
    db.setState("cancelled", { ...initialState, _stateID: 1 }, [{ _stateID: 0, action: {} }]);

    db.wipe("cancelled");

    expect(db.fetch("cancelled", { initialState: true, log: true })).toEqual({ initialState: undefined, log: [] });
    expect(onWipe).toHaveBeenCalledWith("cancelled");
  });

  it("keeps manager state on an asynchronous wipe failure", async () => {
    const onWipe = vi.fn();
    const db = { wipe: vi.fn().mockRejectedValueOnce(new Error("write failed")).mockResolvedValueOnce(undefined) };
    cleanup.installMatchWipeCleanup(db, onWipe);

    await expect(db.wipe("m1")).rejects.toThrow("write failed");
    expect(onWipe).not.toHaveBeenCalled();
    await db.wipe("m1");
    expect(onWipe).toHaveBeenCalledWith("m1");
  });
});
