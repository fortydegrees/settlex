import { describe, expect, it } from "vitest";
import {
  LOBBY_PRESETS,
  applyLobbySettingsPatch,
  buildLobbyGameSetupData,
  matchLobbyPreset,
  normalizeLobbySettings,
  orderLobbySeatsForGame,
  resolveLobbyPreset,
} from "../lobbySettings.js";
import { resolveModeSetup } from "../../game-runtime/setup/initialState.js";

describe("lobby settings", () => {
  it("recognises a preset by its values, however it was reached", () => {
    const edited = applyLobbySettingsPatch(resolveLobbyPreset("duel"), { victoryPoints: 10 });
    expect(matchLobbyPreset(edited)).toBe("custom");
    expect(matchLobbyPreset(applyLobbySettingsPatch(edited, { victoryPoints: 15 }))).toBe("duel");
  });

  it("applies a preset first and individual changes on top", () => {
    expect(applyLobbySettingsPatch(resolveLobbyPreset("duel"), { preset: "standard", timer: "off" }))
      .toEqual({ ...LOBBY_PRESETS.standard, timer: "off" });
  });

  it("falls back to the default for a stored value this version no longer offers", () => {
    expect(normalizeLobbySettings({ ...LOBBY_PRESETS.standard, board: "retired-board" }))
      .toEqual({ ...LOBBY_PRESETS.standard, board: LOBBY_PRESETS.duel.board });
  });

  it("produces setup data the game accepts for every preset and every board", () => {
    for (const preset of Object.keys(LOBBY_PRESETS)) {
      for (const board of ["duel-fair-official-v1", "duel-fair-freeform-v1", "generated-official-spiral-v1", "generated-random-v1"]) {
        const settings = applyLobbySettingsPatch(resolveLobbyPreset(preset), { board });
        const setupData = buildLobbyGameSetupData({ settings, lobbyId: "l1" });
        expect(resolveModeSetup({ numPlayers: 2, setupData }).rulesetSpec).toMatchObject({
          victoryPointsToWin: settings.victoryPoints,
          discardLimit: settings.discardLimit,
          diceMode: settings.dice,
        });
      }
    }
  });

  it("seats whoever goes first in seat 0", () => {
    const seats = [{ accountId: "host" }, { accountId: "guest" }];
    const order = (firstPlayer, random) =>
      orderLobbySeatsForGame({ seats, hostAccountId: "host", firstPlayer, random }).map((seat) => seat.accountId);
    expect(order("host")).toEqual(["host", "guest"]);
    expect(order("guest")).toEqual(["guest", "host"]);
    expect(order("random", () => 0)).toEqual(["guest", "host"]);
    expect(order("random", () => 0.99)).toEqual(["host", "guest"]);
  });
});
