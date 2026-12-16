import { describe, expect, it } from "vitest";
import {
  getGameStatus,
  shouldShowGameStatusTimer,
  STATUS_TYPES
} from "../gameStatus";

describe("getGameStatus", () => {
  const baseCoreState = {
    phase: "normal",
    turn: {
      phase: "preRoll",
      currentPlayerId: "0",
      pendingDiscards: [],
    },
    players: ["0", "1"],
  };

  const baseCtx = {
    phase: "main",
    currentPlayer: "0",
    activePlayers: { "0": "preRoll" },
  };

  describe("rolling status", () => {
    it("returns rolling status when in preRoll stage", () => {
      const status = getGameStatus(baseCoreState, baseCtx);
      expect(status.statusType).toBe(STATUS_TYPES.ROLLING);
      expect(status.text).toBe("Roll Dice");
      expect(status.activePlayerId).toBe("0");
    });

    it("tells the active viewer to roll", () => {
      const status = getGameStatus(baseCoreState, baseCtx, {
        viewerPlayerId: "0",
        playerMap: { "0": { name: "Ada" }, "1": { name: "Bren" } }
      });

      expect(status).toMatchObject({
        kind: "waiting_for_roll",
        title: "Roll dice",
        statusType: STATUS_TYPES.ROLLING,
        activePlayerId: "0"
      });
    });

    it("tells a non-acting viewer who is rolling", () => {
      const status = getGameStatus(baseCoreState, baseCtx, {
        viewerPlayerId: "1",
        playerMap: { "0": { name: "Ada" }, "1": { name: "Bren" } }
      });

      expect(status.title).toBe("Waiting for Ada to roll");
    });
  });

  describe("preGame status", () => {
    it("returns waiting status during preGame", () => {
      const core = {
        phase: "normal",
        turn: {
          phase: "preRoll",
          currentPlayerId: "0",
          pendingDiscards: []
        },
        players: ["0", "1"]
      };
      const ctx = {
        phase: "preGame",
        currentPlayer: "0",
        activePlayers: { all: "waiting" }
      };
      const status = getGameStatus(core, ctx);
      expect(status.statusType).toBe(STATUS_TYPES.THINKING);
      expect(status.text).toBe("Waiting to start");
    });
  });

  describe("thinking status", () => {
    it("returns thinking status when in postRoll stage", () => {
      const core = { ...baseCoreState, turn: { ...baseCoreState.turn, phase: "postRoll" } };
      const ctx = { ...baseCtx, activePlayers: { "0": "postRoll" } };
      const status = getGameStatus(core, ctx);
      expect(status.statusType).toBe(STATUS_TYPES.THINKING);
      expect(status.text).toBe("Your Turn");
    });

    it("tells the active viewer it is their turn", () => {
      const core = { ...baseCoreState, turn: { ...baseCoreState.turn, phase: "postRoll" } };
      const ctx = { ...baseCtx, activePlayers: { "0": "postRoll" } };

      expect(
        getGameStatus(core, ctx, {
          viewerPlayerId: "0",
          playerMap: { "0": { name: "Ada" }, "1": { name: "Bren" } }
        })
      ).toMatchObject({
        kind: "your_turn",
        title: "Your turn",
        activePlayerId: "0"
      });
    });

    it("tells other viewers whose turn it is", () => {
      const core = { ...baseCoreState, turn: { ...baseCoreState.turn, phase: "postRoll" } };
      const ctx = { ...baseCtx, activePlayers: { "0": "postRoll" } };

      expect(
        getGameStatus(core, ctx, {
          viewerPlayerId: "1",
          playerMap: { "0": { name: "Ada" }, "1": { name: "Bren" } }
        }).title
      ).toBe("Ada's turn");
    });
  });

  describe("robber statuses", () => {
    it("returns moving_robber status when in robberMove phase", () => {
      const core = { ...baseCoreState, turn: { ...baseCoreState.turn, phase: "robberMove" } };
      const ctx = { ...baseCtx, activePlayers: { "0": "moveRobber" } };
      const status = getGameStatus(core, ctx);
      expect(status.statusType).toBe(STATUS_TYPES.MOVING_ROBBER);
      expect(status.text).toBe("Move Robber");
    });

    it("personalizes robber movement copy", () => {
      const core = { ...baseCoreState, turn: { ...baseCoreState.turn, phase: "robberMove" } };
      const ctx = { ...baseCtx, activePlayers: { "0": "moveRobber" } };

      expect(
        getGameStatus(core, ctx, {
          viewerPlayerId: "1",
          playerMap: { "0": { name: "Ada" }, "1": { name: "Bren" } }
        }).title
      ).toBe("Ada is moving the robber");
    });

    it("returns stealing status when in robberSteal phase", () => {
      const core = { ...baseCoreState, turn: { ...baseCoreState.turn, phase: "robberSteal" } };
      const ctx = { ...baseCtx, activePlayers: { "0": "stealResource" } };
      const status = getGameStatus(core, ctx);
      expect(status.statusType).toBe(STATUS_TYPES.STEALING);
      expect(status.text).toBe("Choose Player");
    });

    it("personalizes robber steal copy", () => {
      const core = { ...baseCoreState, turn: { ...baseCoreState.turn, phase: "robberSteal" } };
      const ctx = { ...baseCtx, activePlayers: { "0": "stealResource" } };

      expect(
        getGameStatus(core, ctx, {
          viewerPlayerId: "0",
          playerMap: { "0": { name: "Ada" }, "1": { name: "Bren" } }
        }).title
      ).toBe("Choose a player to steal from");

      expect(
        getGameStatus(core, ctx, {
          viewerPlayerId: "1",
          playerMap: { "0": { name: "Ada" }, "1": { name: "Bren" } }
        }).title
      ).toBe("Ada is choosing who to steal from");
    });

    it("returns discarding status when in robberDiscard phase", () => {
      const core = { ...baseCoreState, turn: { ...baseCoreState.turn, phase: "robberDiscard", pendingDiscards: ["0"] } };
      const ctx = { ...baseCtx, activePlayers: { "0": "robberDiscard" } };
      const status = getGameStatus(core, ctx);
      expect(status.statusType).toBe(STATUS_TYPES.DISCARDING);
      expect(status.text).toBe("Discard Cards");
    });

    it("personalizes robber discard copy", () => {
      const core = {
        ...baseCoreState,
        turn: { ...baseCoreState.turn, phase: "robberDiscard", pendingDiscards: ["1"] }
      };
      const ctx = { ...baseCtx, currentPlayer: "0", activePlayers: { "1": "robberDiscard" } };

      expect(
        getGameStatus(core, ctx, {
          viewerPlayerId: "1",
          playerMap: { "0": { name: "Ada" }, "1": { name: "Bren" } }
        }).title
      ).toBe("Discard resources");
    });

    it("uses a plural discard status when multiple players are discarding", () => {
      const core = {
        ...baseCoreState,
        turn: {
          ...baseCoreState.turn,
          phase: "robberDiscard",
          pendingDiscards: ["1", "2"]
        }
      };
      const ctx = {
        ...baseCtx,
        currentPlayer: "0",
        activePlayers: { "1": "robberDiscard", "2": "robberDiscard" }
      };

      expect(
        getGameStatus(core, ctx, {
          viewerPlayerId: "0",
          playerMap: {
            "0": { name: "Ada" },
            "1": { name: "Bren" },
            "2": { name: "Cy" }
          }
        })
      ).toMatchObject({
        kind: "discard_other",
        title: "Players discarding",
        activePlayerId: null
      });
    });
  });

  describe("placement phase statuses", () => {
    it("returns placing_settlement during placement phase", () => {
      const core = { ...baseCoreState, phase: "placement" };
      const ctx = { ...baseCtx, phase: "placement" };
      const status = getGameStatus(core, ctx);
      expect(status.statusType).toBe(STATUS_TYPES.PLACING_SETTLEMENT);
      expect(status.text).toBe("Place Settlement");
    });

    it("uses ctx.currentPlayer for viewer-aware placement copy when core turn state is stale", () => {
      const core = {
        ...baseCoreState,
        phase: "placement",
        turn: { ...baseCoreState.turn, currentPlayerId: "0" }
      };
      const ctx = {
        ...baseCtx,
        phase: "placement",
        currentPlayer: "1",
        activePlayers: { "1": "settlement" }
      };

      expect(
        getGameStatus(core, ctx, {
          viewerPlayerId: "1",
          playerMap: { "0": { name: "Ada" }, "1": { name: "Bren" } }
        })
      ).toMatchObject({
        kind: "placing_settlement_self",
        title: "Place settlement",
        activePlayerId: "1"
      });
    });
  });

  describe("build action statuses", () => {
    it("returns placing_road when playerAction is placeRoad", () => {
      const core = { ...baseCoreState, turn: { ...baseCoreState.turn, phase: "postRoll" } };
      const ctx = { ...baseCtx, activePlayers: { "0": "postRoll" } };
      const status = getGameStatus(core, ctx, "placeRoad");
      expect(status.statusType).toBe(STATUS_TYPES.PLACING_ROAD);
      expect(status.text).toBe("Place Road");
    });

    it("returns placing_settlement when playerAction is placeSettlement", () => {
      const core = { ...baseCoreState, turn: { ...baseCoreState.turn, phase: "postRoll" } };
      const ctx = { ...baseCtx, activePlayers: { "0": "postRoll" } };
      const status = getGameStatus(core, ctx, "placeSettlement");
      expect(status.statusType).toBe(STATUS_TYPES.PLACING_SETTLEMENT);
      expect(status.text).toBe("Place Settlement");
    });

    it("returns placing_city when playerAction is placeCity", () => {
      const core = { ...baseCoreState, turn: { ...baseCoreState.turn, phase: "postRoll" } };
      const ctx = { ...baseCtx, activePlayers: { "0": "postRoll" } };
      const status = getGameStatus(core, ctx, "placeCity");
      expect(status.statusType).toBe(STATUS_TYPES.PLACING_CITY);
      expect(status.text).toBe("Place City");
    });

    it("returns placing_road when playerAction is roadBuilding", () => {
      const core = { ...baseCoreState, turn: { ...baseCoreState.turn, phase: "postRoll" } };
      const ctx = { ...baseCtx, activePlayers: { "0": "postRoll" } };
      const status = getGameStatus(core, ctx, "roadBuilding");
      expect(status.statusType).toBe(STATUS_TYPES.PLACING_ROAD);
      expect(status.text).toBe("Place Road");
    });
  });

  describe("timer alignment", () => {
    it("shows the server's robber timer only during robber placement", () => {
      const timer = { kind: "stage", stageKey: "main:moveRobber", remainingMs: 4_000 };
      const robberTurn = { ...baseCoreState.turn, phase: "robberMove" };
      const robberStatus = getGameStatus({ ...baseCoreState, turn: robberTurn }, baseCtx);
      expect(shouldShowGameStatusTimer(robberStatus, timer)).toBe(true);
      expect(shouldShowGameStatusTimer({ kind: "your_turn" }, timer)).toBe(false);
    });

    it("hides a stale pre-roll timer once status has advanced to your turn", () => {
      const status = {
        kind: "your_turn",
        statusType: STATUS_TYPES.THINKING
      };

      expect(
        shouldShowGameStatusTimer(status, {
          kind: "stage",
          stageKey: "main:preRoll",
          remainingMs: 4000
        })
      ).toBe(false);
    });
  });
});

describe("spectator narration for replay frames", () => {
  const core = {
    phase: "normal",
    turn: { phase: "preRoll", currentPlayerId: "0", pendingDiscards: [] },
    players: ["0", "1"],
  };
  const ctx = { phase: "main", currentPlayer: "0", activePlayers: { "0": "preRoll" } };
  const playerMap = { "0": { name: "Ada" }, "1": { name: "Bren" } };

  const spectator = { viewerPlayerId: null, playerMap };

  it("narrates a roll when the viewer is neutral and prompts the live acting seat", () => {
    expect(getGameStatus(core, ctx, spectator).title).toBe("Waiting for Ada to roll");
    expect(getGameStatus(core, ctx, { viewerPlayerId: "0", playerMap }).title).toBe("Roll dice");
  });

  it("follows the remaining discarders without giving a replay viewer an instruction", () => {
    const titleFor = (pendingDiscards) => getGameStatus({
      ...core, turn: { ...core.turn, phase: "robberDiscard", pendingDiscards },
    }, ctx, spectator).title;
    expect(titleFor(["0", "1"])).toBe("Players discarding");
    expect(titleFor(["0"])).toBe("Ada discarding");
  });
});
