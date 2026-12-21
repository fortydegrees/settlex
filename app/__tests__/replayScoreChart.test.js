import { describe, expect, it } from "vitest";
import {
  getReplayChartKeyboardSeekIndex,
  getReplayEventIndexAtChartX,
  getReplayMomentPosition,
  getVisibleReplayScoreData,
} from "../_features/replay/components/ReplayScoreChart";

it.each([0, 2, 3])("keeps the full score series and turn positions when reading event %s", (currentEventIndex) => {
  const scoreSeries = [0, 1, 2, 3].map((eventIndex) => ({ eventIndex, scoresByPlayerId: { a: eventIndex + 2 } }));
  const turnStarts = [{ turn: 1, eventIndex: 0 }, { turn: 2, eventIndex: 2 }, { turn: 3, eventIndex: 3 }];
  const result = getVisibleReplayScoreData({ scoreSeries, turnStarts, currentEventIndex });
  expect(result.visibleScoreSeries).toEqual(scoreSeries);
  expect(result.visibleTurnStarts).toEqual(turnStarts);
  expect(result.currentScores).toEqual({ a: currentEventIndex + 2 });
});

describe("Replay score previews", () => {
  const scoreSeries = [
    { eventIndex: 0, scoresByPlayerId: { a: 0 } },
    { eventIndex: 95, scoresByPlayerId: { a: 4, b: 5 } },
    { eventIndex: 100, scoresByPlayerId: { a: 10, b: 5 } },
  ];
  const position = (moment) => getReplayMomentPosition({
    moment, scoreSeries, eventCount: 101, maxScore: 10,
  });

  it("keeps the plot clear without a preview or a recorded score", () => {
    expect(position(null)).toBeNull();
    expect(position({ eventIndex: 95, playerId: "missing" })).toBeNull();
    expect(position({ eventIndex: 99, playerId: "a" })).toBeNull();
  });

  it("previews the chosen player's score at the exact event, including the endpoints", () => {
    expect(position({ eventIndex: 0, playerId: "a" })).toEqual({ left: "0%", bottom: "0%" });
    expect(position({ eventIndex: 95, playerId: "a" })).toEqual({ left: "95%", bottom: "40%" });
    expect(position({ eventIndex: 95, playerId: "b" })).toEqual({ left: "95%", bottom: "50%" });
    expect(position({ eventIndex: 100, playerId: "a" })).toEqual({ left: "100%", bottom: "100%" });
  });
});

describe("ReplayScoreChart seeking", () => {
  it("maps clicks within the plotted area to a replay event", () => {
    expect(
      getReplayEventIndexAtChartX({
        clientX: 280,
        rectLeft: 100,
        rectWidth: 338,
        eventCount: 11,
      })
    ).toBe(5);
  });

  it("clamps clicks outside the plotted area", () => {
    const input = { rectLeft: 100, rectWidth: 338, eventCount: 11 };

    expect(getReplayEventIndexAtChartX({ ...input, clientX: 100 })).toBe(0);
    expect(getReplayEventIndexAtChartX({ ...input, clientX: 500 })).toBe(10);
  });

  it("implements horizontal slider keyboard seeking", () => {
    const input = { currentEventIndex: 5, eventCount: 8 };
    expect(
      getReplayChartKeyboardSeekIndex({ ...input, key: "ArrowLeft" })
    ).toBe(4);
    expect(
      getReplayChartKeyboardSeekIndex({ ...input, key: "ArrowRight" })
    ).toBe(6);
    expect(
      getReplayChartKeyboardSeekIndex({ ...input, key: "ArrowDown" })
    ).toBe(4);
    expect(
      getReplayChartKeyboardSeekIndex({ ...input, key: "ArrowUp" })
    ).toBe(6);
    expect(getReplayChartKeyboardSeekIndex({ ...input, key: "Home" })).toBe(
      0
    );
    expect(getReplayChartKeyboardSeekIndex({ ...input, key: "End" })).toBe(7);
    expect(
      getReplayChartKeyboardSeekIndex({ ...input, key: "Enter" })
    ).toBeNull();
    expect(
      getReplayChartKeyboardSeekIndex({
        currentEventIndex: 7,
        eventCount: 8,
        key: "ArrowUp",
      })
    ).toBe(7);
    expect(
      getReplayChartKeyboardSeekIndex({
        currentEventIndex: 0,
        eventCount: 8,
        key: "ArrowDown",
      })
    ).toBe(0);
  });
});
