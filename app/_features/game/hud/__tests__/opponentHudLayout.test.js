import { describe, expect, it } from "vitest";
import { getOpponentHudLayout } from "../opponentHudLayout";

const players = [
  { id: "0", name: "Bottom" },
  { id: "1", name: "Top" },
  { id: "2", name: "Third" }
];

describe("getOpponentHudLayout", () => {
  it("places the first stable seat at the bottom for a neutral desktop duel", () => {
    expect(
      getOpponentHudLayout({
        opponents: players.slice(0, 2),
        isNeutralViewer: true,
        isPhoneLayout: false
      })
    ).toEqual({
      topOpponents: [players[1]],
      bottomOpponent: players[0]
    });
  });

  it("keeps seated and multiplayer desktop opponent rows unchanged", () => {
    expect(
      getOpponentHudLayout({
        opponents: players.slice(0, 2),
        isNeutralViewer: false,
        isPhoneLayout: false
      })
    ).toEqual({
      topOpponents: players.slice(0, 2),
      bottomOpponent: null
    });

    expect(
      getOpponentHudLayout({
        opponents: players,
        isNeutralViewer: true,
        isPhoneLayout: false
      })
    ).toEqual({ topOpponents: players, bottomOpponent: null });
  });

  it("preserves the existing one-box phone presentation", () => {
    expect(
      getOpponentHudLayout({
        opponents: players.slice(0, 2),
        isNeutralViewer: true,
        isPhoneLayout: true
      })
    ).toEqual({ topOpponents: [players[0]], bottomOpponent: null });
  });

  it("shows a pending opponent in the live phone HUD and returns to the usual seat after discarding", () => {
    const layout = (pendingDiscards) => getOpponentHudLayout({
      opponents: players, isPhoneLayout: true, pendingDiscards,
    }).topOpponents;
    expect(layout(["local", "1", "2"])).toEqual([players[1]]);
    expect(layout(["2"])).toEqual([players[2]]);
    expect(layout([])).toEqual([players[0]]);
  });
});
