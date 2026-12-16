import { describe, expect, it, vi } from "vitest";
import {
  createMatchRoomRefresh,
  resolveLiveMatchClientMode,
  resolveMatchRoomIdentity,
  resolveOpenSeatSelection,
  startRoomProfileLookup,
} from "../matchRoomState.js";

describe("optional match room profile", () => {
  const match = { players: [{ id: 1, name: "Ben" }, { id: 0, name: "  Ada  " }] };
  const seat = { playerID: "0", credentials: "secret", clientMode: "player" };

  it("uses the matching seat name for reconnects, including interrupted duels", () => {
    for (const clientMode of ["player", "interrupted"]) {
      expect(resolveMatchRoomIdentity({ ...seat, match, clientMode })).toMatchObject({
        seatName: "Ada", needsProfile: false,
      });
    }
  });

  it.each([undefined, "", "   ", " [bot] "])("keeps a fallback for an unusable seat name (%j)", name => {
    const updated = { players: [match.players[0], { id: 0, name }], setupData: { matchKind: "public" } };
    expect(resolveMatchRoomIdentity({ ...seat, match: updated })).toMatchObject({
      seatName: "", needsProfile: true,
    });
  });

  it("falls back to the account if a refresh removes the seat or the match", () => {
    const updated = { players: [match.players[0]] };
    expect(resolveMatchRoomIdentity({ ...seat, match: updated }).needsProfile).toBe(true);
    expect(resolveMatchRoomIdentity({ ...seat, match: null }).needsProfile).toBe(true);
  });

  it("only looks up the join label when a custom room is open to the viewer", () => {
    const room = { match: { players: [match.players[0], { id: 0 }] }, clientMode: "room" };
    expect(resolveMatchRoomIdentity({ ...room, clientMode: "spectator" }).needsProfile).toBe(false);
    expect(resolveMatchRoomIdentity(room).needsProfile).toBe(true);
    expect(resolveMatchRoomIdentity({ ...room, isEndedInvite: true }).needsProfile).toBe(false);
    const ranked = { ...room.match, metadata: { setupData: { matchKind: "public" } } };
    expect(resolveMatchRoomIdentity({ ...room, match: ranked }).needsProfile).toBe(false);
  });

  it("distinguishes a confirmed guest from a failed or incomplete lookup", async () => {
    const lookup = (loadAccount) => new Promise(onResult => startRoomProfileLookup({ loadAccount, onResult }));
    expect(await lookup(async () => ({ account: null }))).toEqual({ status: "ready", name: "" });
    expect(await lookup(async () => null)).toEqual({ status: "unavailable" });
    expect(await lookup(async () => ({ account: { currentUsername: " " } }))).toEqual({ status: "unavailable" });
    expect(await lookup(async () => { throw new Error("offline"); })).toEqual({ status: "unavailable" });
  });

  it("ignores an obsolete profile after changing account, leaving the room or joining", async () => {
    let finish;
    const previous = new Promise(resolve => { finish = resolve; });
    const onResult = vi.fn();
    const cancel = startRoomProfileLookup({ loadAccount: () => previous, onResult });
    cancel();
    startRoomProfileLookup({ loadAccount: async () => ({ account: { currentUsername: "Ben" } }), onResult });
    finish({ account: { currentUsername: "Ada" } });
    await previous;
    expect(onResult.mock.calls).toEqual([[{ status: "ready", name: "Ben" }]]);
  });
});

describe("match room state", () => {
  it("keeps the current invite across a temporary poll error and clears it only after confirmed removal", async () => {
    const onMatch = vi.fn(), onError = vi.fn(), onLoading = vi.fn();
    const pending = { matchID: "m", players: [{ id: 0, name: "Alice" }, { id: 1 }] };
    const loadMatch = vi.fn()
      .mockResolvedValueOnce(pending)
      .mockRejectedValueOnce(new Error("temporarily offline"))
      .mockResolvedValueOnce(null)
      .mockRejectedValueOnce(Object.assign(new Error("gone"), { status: 404 }));
    const { refresh } = createMatchRoomRefresh({ loadMatch, onMatch, onError, onLoading });
    await refresh();
    await refresh();
    await refresh();
    expect(onMatch.mock.calls).toEqual([[pending]]);
    expect(onError).toHaveBeenCalledWith("temporarily offline");
    await refresh();
    expect(onMatch).toHaveBeenLastCalledWith(null);
    expect(onLoading).toHaveBeenLastCalledWith(false);
  });

  it("ignores an older lookup that finishes after the invite has been accepted or the room is closed", async () => {
    let finishFirst;
    const previous = new Promise(resolve => { finishFirst = resolve; });
    const accepted = { matchID: "m", players: [{ id: 0, name: "Alice" }, { id: 1, name: "Bob" }] };
    const loadMatch = vi.fn().mockReturnValueOnce(previous).mockResolvedValueOnce(accepted).mockResolvedValueOnce(accepted);
    const onMatch = vi.fn();
    const { refresh, cancel } = createMatchRoomRefresh({ loadMatch, onMatch, onError: vi.fn(), onLoading: vi.fn() });
    const older = refresh();
    await refresh();
    finishFirst({ matchID: "m", players: [{ id: 0, name: "Alice" }, { id: 1 }] });
    await older;
    const abandoned = refresh();
    cancel();
    await abandoned;
    expect(onMatch.mock.calls).toEqual([[accepted]]);
  });
  it("keeps interrupted recovery ahead of credentialed and spectator board modes", () => {
    expect(
      resolveLiveMatchClientMode({
        interruptedDuel: true,
        credentials: "secret",
        playerID: "1",
        isSpectating: true,
      })
    ).toBe("interrupted");
    expect(
      resolveLiveMatchClientMode({
        credentials: "secret",
        playerID: "1",
      })
    ).toBe("player");
    expect(resolveLiveMatchClientMode({ isSpectating: true })).toBe(
      "spectator"
    );
    expect(resolveLiveMatchClientMode()).toBe("room");
  });

  it("never retargets a credentialed, challenge, or spectator seat", () => {
    const openSeats = [{ id: 0, name: "" }, { id: 1, name: "" }];

    expect(
      resolveOpenSeatSelection({
        credentials: "secret",
        openSeats,
        playerID: "1",
      })
    ).toBe("1");
    expect(
      resolveOpenSeatSelection({
        spectatorMode: true,
        openSeats,
        playerID: "1",
      })
    ).toBe("1");
  });

  it("selects the first open seat only when the current room selection is invalid", () => {
    const openSeats = [{ id: 2, name: "" }, { id: 3, name: "" }];

    expect(
      resolveOpenSeatSelection({ openSeats, playerID: "3" })
    ).toBe("3");
    expect(
      resolveOpenSeatSelection({ openSeats, playerID: "1" })
    ).toBe("2");
    expect(
      resolveOpenSeatSelection({ openSeats: [], playerID: "1" })
    ).toBe("1");
  });
});
