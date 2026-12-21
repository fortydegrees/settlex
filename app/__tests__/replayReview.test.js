import { describe, expect, it } from "vitest";
import { buildReplayTimeline } from "../_features/replay/replayTimeline";
import { describeReplayEvent, getRevealedScores } from "../_features/replay/replayReview";

const playerMap = { 0: { name: "Oak" }, 1: { name: "Pine" } };
const describeAction = (logEntry, options = {}) => describeReplayEvent({
  event: { logEntry, eventIndex: 7 }, playerMap, perspectiveId: "1", revealAllHands: false, ...options,
});

describe("replay review", () => {
  it("adds only the VP cards actually in hand at each cursor and keeps the public series intact", () => {
    const scoreSeries = [0, 1].map(eventIndex => ({ eventIndex, scoresByPlayerId: { 0: 8 } }));
    const events = [["knight"], ["knight", "victoryPoint"]].map(devCards => ({
      state: { G: { core: { playerStateById: { 0: { devCards } } } } },
    }));
    const timeline = { events, scoreSeries, players: [{ id: "0" }] };
    expect(getRevealedScores(timeline).map(row => row.scoresByPlayerId[0])).toEqual([8, 9]);
    expect(scoreSeries[1].scoresByPlayerId[0]).toBe(8);
    expect(getRevealedScores({ ...timeline, events: events.slice(0, 1) })).toBeNull();
    events[0].state.G.core.playerStateById[0].devCards = ["hidden"];
    expect(getRevealedScores(timeline)).toBeNull();
  });

  it("recognises an unlogged terminal position without disclosing private notes", () => {
    const event = { eventIndex: 3, state: { ctx: { gameover: { winnerId: "0" } } },
      label: "Observed state update", annotation: { notes: ["hidden"] } };
    expect(describeReplayEvent({ event, playerMap }).text).toBe("Match finished");
  });

  it("keeps the label, description and art private until the perspective allows them", () => {
    const purchase = { type: "dev:buy", actorId: "0", data: { cardType: "victoryPoint" } };
    const masked = describeAction(purchase);
    expect(masked.icon).toEqual({ kind: "devCard", cardType: null });
    expect(JSON.stringify(masked)).not.toMatch(/victory/i);
    expect(describeAction(purchase, { perspectiveId: "0" }).icon.cardType).toBe("victoryPoint");
    expect(describeAction(purchase, { revealAllHands: true }).icon.cardType).toBe("victoryPoint");
    const annotation = { label: "Drew a secret card" };
    expect(describeReplayEvent({ event: { annotation, label: annotation.label }, playerMap }).text).toBe("Board updated");
  });

  it("picks the game outcome between boundary rows in an imported finish", () => {
    const boundary = { type: "turn:end", actorId: null, data: {} };
    const win = { type: "game:over", actorId: "0", data: { winnerId: "0" } };
    const frames = [{ index: 0, annotation: { label: "Game ended" },
      state: { G: { gameLog: [boundary, win, boundary] }, ctx: { turn: 77 } } }];
    const { events } = buildReplayTimeline({ frames });
    expect(describeReplayEvent({ event: events[0], playerMap })).toMatchObject({ playerId: "0", text: "Won the game" });
  });

  it("summarises long discards once and identifies a key move at its exact event", () => {
    const discard = { type: "discard", actorId: "0", data: { resources: { Brick: 1, Wood: 3, Ore: 4 } } };
    const moment = { eventIndex: 8, kind: "largestArmy", playerId: "0", title: "Oak claimed Largest Army", description: "claimed Largest Army" };
    expect(describeAction(discard, { moments: [moment] })).toMatchObject({ text: "Discarded 8 cards", playerId: "0" });
    expect(describeAction(null, { moments: [{ ...moment, eventIndex: 7 }] })).toMatchObject({
      text: "Claimed Largest Army", compact: "Largest Army", icon: { kind: "award", award: "largestArmy" },
    });
  });
});
