import { describe, expect, it } from "vitest";
import { getBoardPlayerAction, getTurnInteractionFrame } from "../turnInteractionFrame";

function frame(phase, stage, turn = 2, player = "0") {
  return {
    ctx: { phase, turn, currentPlayer: player, activePlayers: { [player]: stage } },
    G: { core: { phase: phase === "main" ? "normal" : phase, turn: { phase: stage, hasRolled: stage === "postRoll" } } },
  };
}

describe("turn controls while an earlier frame is animating", () => {
  it.each([
    ["placement", "settlement", "road"],
    ["placement", "road", "settlement"],
    ["main", "postRoll", "roadBuilding"],
    ["main", "roadBuilding", "roadBuilding"],
    ["main", "roadBuilding", "postRoll"],
    ["main", "preRoll", "postRoll"],
  ])("uses the latest %s frame from %s to %s", (phase, before, after) => {
    const presented = frame(phase, before);
    const live = frame(phase, after);
    expect(getTurnInteractionFrame(presented, live)).toBe(live);
  });

  it.each(["moveRobber", "discard", "devCardChoice"])("preserves the presentation for %s", (stage) => {
    const presented = frame("main", "preRoll");
    expect(getTurnInteractionFrame(presented, frame("main", stage))).toBe(presented);
  });

  it("can receive the next player's confirmed roll before the previous turn finishes animating", () => {
    const previous = frame("main", "postRoll", 2, "0");
    const next = frame("main", "postRoll", 3, "1");
    expect(getTurnInteractionFrame(previous, next)).toBe(next);
  });

  it("only arms free-road input for the live seat resolving the card", () => {
    const roads = frame("main", "roadBuilding");
    expect(getBoardPlayerAction(roads, "0", null)).toBe("roadBuilding");
    expect(getBoardPlayerAction(roads, "1", null)).toBeNull();
    expect(getBoardPlayerAction(roads, null, null)).toBeNull();
    expect(getBoardPlayerAction({ ...roads, isReplay: true }, "0", null)).toBeNull();
    expect(getBoardPlayerAction(frame("main", "postRoll"), "0", null)).toBeNull();
  });

  it("keeps the replay frame and ignores the selected action even from the acting seat", () => {
    const replay = { ...frame("main", "preRoll"), isReplay: true };
    const live = frame("main", "roadBuilding");
    const turn = getTurnInteractionFrame(replay, live);
    expect(turn).toBe(replay);
    expect(getBoardPlayerAction(turn, "0", "road")).toBeNull();
  });

  it("retains the presented frame for unrelated moves within post-roll", () => {
    const presented = frame("main", "postRoll");
    expect(getTurnInteractionFrame(presented, frame("main", "postRoll"))).toBe(presented);
    expect(getTurnInteractionFrame(presented, null)).toBe(presented);
  });
});
