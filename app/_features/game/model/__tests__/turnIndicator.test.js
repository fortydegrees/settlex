import { describe, expect, it } from "vitest";
import { getGameStatus } from "../gameStatus";
import {
  getDiceSeat,
  getDiceTone,
  getSeatTurnRole,
  getTurnAttentionReason,
  getTurnIndicatorState,
  getTurnStatusLines,
} from "../turnIndicator";

const playerMap = { "0": "Ada", "1": "Ben" };

const mainState = ({ currentPlayer = "0", turnPhase = "preRoll", pendingDiscards = [] } = {}) => ({
  core: {
    phase: "normal",
    turn: { phase: turnPhase, currentPlayerId: currentPlayer, pendingDiscards },
    players: ["0", "1"],
  },
  ctx: { phase: "main", currentPlayer, activePlayers: { [currentPlayer]: turnPhase } },
});

const describeFor = ({ core, ctx }, viewerPlayerId, extra = {}) => {
  const turnState = getTurnIndicatorState({ core, ctx, viewerPlayerId, ...extra });
  const status = getGameStatus(core, ctx, { viewerPlayerId, playerMap });
  const lines = getTurnStatusLines(status, {
    turnState,
    viewerPlayerId,
    playerMap,
    discardCountByPlayerId: { "0": 5, "1": 4 },
  });
  return { turnState, lines };
};

describe("turn owner and actor", () => {
  it("your turn before the roll: you own the turn and hold the live dice", () => {
    const state = mainState({ currentPlayer: "0" });
    const { turnState, lines } = describeFor(state, "0");

    expect(turnState.viewerIsTurnOwner).toBe(true);
    expect(getSeatTurnRole(turnState, "0")).toBe("turn");
    expect(getSeatTurnRole(turnState, "1")).toBe("waiting");
    expect(lines.owner).toMatchObject({ text: "Your turn", isViewer: true, playerId: "0" });
    expect(lines.step).toMatchObject({ text: "Roll dice", tone: "act" });
    expect(getDiceSeat(turnState)).toBe("self");
    expect(getDiceTone({ turnState, turnPhase: "preRoll", canRoll: true })).toBe("live");
  });

  it("their turn: the dice sit with them, faded until they roll", () => {
    const state = mainState({ currentPlayer: "1" });
    const { turnState, lines } = describeFor(state, "0");

    expect(turnState.viewerIsTurnOwner).toBe(false);
    expect(getSeatTurnRole(turnState, "1")).toBe("turn");
    expect(getSeatTurnRole(turnState, "0")).toBe("waiting");
    expect(lines.owner).toMatchObject({ text: "Ben's turn", isViewer: false, playerId: "1" });
    expect(lines.step).toMatchObject({ name: "Ben", text: "to roll" });
    expect(getDiceSeat(turnState)).toBe("opponent");
    expect(getDiceTone({ turnState, turnPhase: "preRoll", canRoll: false })).toBe("stale");
    expect(getDiceTone({ turnState, turnPhase: "postRoll", canRoll: false })).toBe("fresh");
  });

  it("their 7 makes you discard without taking the turn away from them", () => {
    const state = mainState({ currentPlayer: "1", turnPhase: "robberDiscard", pendingDiscards: ["0"] });
    const { turnState, lines } = describeFor(state, "0");

    expect(turnState.turnOwnerId).toBe("1");
    expect(turnState.viewerMustAct).toBe(true);
    expect(turnState.viewerActsOutOfTurn).toBe(true);
    expect(getSeatTurnRole(turnState, "1")).toBe("turn");
    expect(getSeatTurnRole(turnState, "0")).toBe("act");
    expect(lines.owner.text).toBe("Ben's turn");
    expect(lines.step).toMatchObject({ text: "Discard 5 cards", tone: "act" });
    expect(getDiceSeat(turnState)).toBe("opponent");
  });

  it("keeps the local discard instruction when both players owe cards", () => {
    const state = mainState({ currentPlayer: "1", turnPhase: "robberDiscard", pendingDiscards: ["0", "1"] });
    const { turnState, lines } = describeFor(state, "0");

    expect(getSeatTurnRole(turnState, "1")).toBe("turn");
    expect(lines.step.text).toBe("Discard 5 cards");
  });

  it("your 7: the opponent acts, you keep the turn and wait", () => {
    const state = mainState({ currentPlayer: "0", turnPhase: "robberDiscard", pendingDiscards: ["1"] });
    const { turnState, lines } = describeFor(state, "0");

    expect(turnState.viewerMustAct).toBe(false);
    expect(getSeatTurnRole(turnState, "0")).toBe("turn");
    expect(getSeatTurnRole(turnState, "1")).toBe("act");
    expect(lines.owner.text).toBe("Your turn");
    expect(lines.step).toMatchObject({ name: "Ben", text: "discarding", tone: "default" });
  });

  it("gives spectators one prompt as discards go from several players to one", () => {
    const view = (pendingDiscards) => describeFor(
      mainState({ turnPhase: "robberDiscard", pendingDiscards }), null
    );
    const both = view(["0", "1"]);
    expect(both.turnState.viewerMustAct).toBe(false);
    expect(both.lines.step).toEqual({ text: "Players discarding", tone: "default" });
    expect(view(["1"]).lines.step).toEqual({ name: "Ben", text: "discarding", tone: "default" });
  });

  it("setup placement has turns but no dice", () => {
    const state = mainState({ currentPlayer: "1" });
    state.core.phase = "placement";
    const { turnState, lines } = describeFor(state, "0");

    expect(getSeatTurnRole(turnState, "1")).toBe("turn");
    expect(lines.step).toMatchObject({ name: "Ben", text: "placing settlement" });
    expect(getDiceSeat(turnState)).toBe("hidden");
  });

  it("pregame and game over show no turn at all", () => {
    const pregame = mainState({ currentPlayer: "0" });
    pregame.ctx.phase = "preGame";
    const pregameState = getTurnIndicatorState({ ...pregame, viewerPlayerId: "0" });
    expect(getSeatTurnRole(pregameState, "0")).toBeNull();

    const over = getTurnIndicatorState({ ...mainState(), viewerPlayerId: "0", isGameOver: true });
    expect(over.turnOwnerId).toBeNull();
    expect(getSeatTurnRole(over, "0")).toBeNull();
    expect(getSeatTurnRole(over, "1")).toBeNull();
  });

  it("a spectator reads the turn by name and never as an instruction", () => {
    const state = mainState({ currentPlayer: "1" });
    const { turnState, lines } = describeFor(state, null);

    expect(turnState.viewerIsTurnOwner).toBe(false);
    expect(lines.owner).toMatchObject({ text: "Ben's turn", isViewer: false });
    expect(lines.step).toMatchObject({ name: "Ben", text: "to roll" });
    expect(getDiceSeat(turnState)).toBe("opponent");
  });
});

describe("background-tab turn alerts", () => {
  const reasonFor = (state, viewerPlayerId, { canAlertLocalSeat = true, isGameOver = false } = {}) => {
    const turnState = getTurnIndicatorState({ ...state, viewerPlayerId, isGameOver });
    const status = getGameStatus(state.core, state.ctx, { viewerPlayerId, playerMap });
    return getTurnAttentionReason({
      turnState,
      statusKind: status.kind,
      statusActivePlayerId: status.activePlayerId,
      canAlertLocalSeat,
    });
  };

  it("alerts you when the turn is yours", () => {
    expect(reasonFor(mainState({ currentPlayer: "0" }), "0")).toBe("your-turn");
  });

  it("stays quiet on their turn", () => {
    expect(reasonFor(mainState({ currentPlayer: "1" }), "0")).toBeNull();
  });

  it("alerts you to discard on their turn", () => {
    const state = mainState({ currentPlayer: "1", turnPhase: "robberDiscard", pendingDiscards: ["0"] });
    expect(reasonFor(state, "0")).toBe("your-move");
  });

  it("waits quietly on your own 7 while they discard", () => {
    const state = mainState({ currentPlayer: "0", turnPhase: "robberDiscard", pendingDiscards: ["1"] });
    expect(reasonFor(state, "0")).toBeNull();
  });

  it("never alerts a bot seat, a spectator or a finished game", () => {
    const state = mainState({ currentPlayer: "0" });
    expect(reasonFor(state, "0", { canAlertLocalSeat: false })).toBeNull();
    expect(reasonFor(state, null)).toBeNull();
    expect(reasonFor(state, "0", { isGameOver: true })).toBeNull();
  });
});
