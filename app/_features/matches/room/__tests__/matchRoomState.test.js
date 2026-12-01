import { describe, expect, it, vi } from "vitest";
import {
  buildInterruptedDuelLeavePayload,
  createMatchRoomRefresh,
  resolveInterruptedDuelLeaveFailure,
  resolveLiveMatchClientMode,
  resolveOpenSeatSelection,
} from "../matchRoomState.js";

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
        pendingChallengeState: { status: "pending" },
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

  it("builds the credentialed matchmaking-cancel payload for recovery", () => {
    expect(
      buildInterruptedDuelLeavePayload({
        matchID: "duel-42",
        playerID: "1",
        credentials: "secret-1",
      })
    ).toEqual({
      matchID: "duel-42",
      playerID: "1",
      credentials: "secret-1",
      intent: "matchmaking_cancel",
    });
  });

  it("refreshes a duel that filled concurrently and surfaces other leave errors", () => {
    expect(
      resolveInterruptedDuelLeaveFailure({
        code: "MATCH_FOUND",
        message: "Another player joined.",
      })
    ).toEqual({
      refreshMatch: true,
      message: "",
    });
    expect(
      resolveInterruptedDuelLeaveFailure(
        new Error("The duel could not be released.")
      )
    ).toEqual({
      refreshMatch: false,
      message: "The duel could not be released.",
    });
    expect(resolveInterruptedDuelLeaveFailure(null)).toEqual({
      refreshMatch: false,
      message: "Failed to leave the interrupted duel.",
    });
  });
});
