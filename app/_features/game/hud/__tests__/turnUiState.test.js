import { describe, expect, it } from "vitest";
import {
  canRenderDevPlayModal,
  shouldCloseTradeDrawer
} from "../turnUiState";

const baseCtx = {
  phase: "main",
  currentPlayer: "0",
  activePlayers: { "0": "postRoll" }
};

describe("turnUiState", () => {
  describe("shouldCloseTradeDrawer", () => {
    it("keeps the trade drawer open while the viewer still owns postRoll", () => {
      expect(
        shouldCloseTradeDrawer({
          tradeOpen: true,
          playerID: "0",
          ctx: baseCtx,
          corePhase: "normal",
          isGameOver: false
        })
      ).toBe(false);
    });

    it("closes the trade drawer when the turn passes to another player", () => {
      expect(
        shouldCloseTradeDrawer({
          tradeOpen: true,
          playerID: "0",
          ctx: {
            phase: "main",
            currentPlayer: "1",
            activePlayers: { "1": "preRoll" }
          },
          corePhase: "normal",
          isGameOver: false
        })
      ).toBe(true);
    });

    it("closes the trade drawer when the viewer leaves postRoll", () => {
      expect(
        shouldCloseTradeDrawer({
          tradeOpen: true,
          playerID: "0",
          ctx: {
            phase: "main",
            currentPlayer: "0",
            activePlayers: { "0": "moveRobber" }
          },
          corePhase: "normal",
          isGameOver: false
        })
      ).toBe(true);
    });
  });

  describe("shouldCloseTradeDrawer with a build action", () => {
    const args = (playerAction) => ({
      tradeOpen: true,
      playerID: "0",
      ctx: baseCtx,
      corePhase: "normal",
      isGameOver: false,
      playerAction
    });

    it.each(["placeRoad", "placeSettlement", "placeCity"])(
      "closes the trade drawer when %s starts",
      (action) => {
        expect(shouldCloseTradeDrawer(args(action))).toBe(true);
      }
    );

    it.each([null, "roadBuilding"])(
      "keeps the trade drawer open for %s",
      (action) => {
        expect(shouldCloseTradeDrawer(args(action))).toBe(false);
      }
    );
  });

  describe("canRenderDevPlayModal", () => {
    it("renders a player-owned Year of Plenty dialog during forced dev-card choice", () => {
      expect(
        canRenderDevPlayModal({
          devPlay: { type: "yearOfPlenty", playerId: "0" },
          playerID: "0",
          ctx: {
            phase: "main",
            currentPlayer: "0",
            activePlayers: { "0": "devCardChoice" }
          },
          corePhase: "normal",
          isGameOver: false
        })
      ).toBe(true);
    });

    it("hides the dev-card dialog outside the forced choice stage", () => {
      expect(
        canRenderDevPlayModal({
          devPlay: { type: "yearOfPlenty", playerId: "0" },
          playerID: "0",
          ctx: {
            phase: "main",
            currentPlayer: "0",
            activePlayers: { "0": "preRoll" }
          },
          corePhase: "normal",
          isGameOver: false
        })
      ).toBe(false);
    });

    it("hides the dev-card dialog after the turn has passed", () => {
      expect(
        canRenderDevPlayModal({
          devPlay: { type: "yearOfPlenty", playerId: "0" },
          playerID: "0",
          ctx: {
            phase: "main",
            currentPlayer: "1",
            activePlayers: { "1": "preRoll" }
          },
          corePhase: "normal",
          isGameOver: false
        })
      ).toBe(false);
    });
  });
});
