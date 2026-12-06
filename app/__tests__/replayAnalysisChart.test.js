import { describe, expect, it } from "vitest";
import {
  getAnalysisChartData,
  getAnalysisValueAt,
} from "../_features/replay/components/ReplayAnalysisChart";

const analysis = {
  players: [{ id: "0" }, { id: "1" }],
  rolls: [
    { eventIndex: 4, byPlayer: { 0: { rate: 0.3, luckSoFar: 0.7 }, 1: { rate: 0.5, luckSoFar: 1.5 } } },
    { eventIndex: null, byPlayer: { 0: { rate: 0.3, luckSoFar: 9 }, 1: { rate: 0.5, luckSoFar: 9 } } },
    { eventIndex: 9, byPlayer: { 0: { rate: 0.14, luckSoFar: 1.6 }, 1: { rate: 0.22, luckSoFar: 1.3 } } },
  ],
};

describe("replay analysis chart data", () => {
  it("starts luck level and holds each roll's value until the next roll", () => {
    const data = getAnalysisChartData(analysis, "luck");

    expect(data.map(({ eventIndex }) => eventIndex)).toEqual([0, 4, 9]);
    expect(getAnalysisValueAt(data, 2)).toEqual({ 0: 0, 1: 0 });
    expect(getAnalysisValueAt(data, 7)).toEqual({ 0: 0.7, 1: 1.5 });
    expect(getAnalysisValueAt(data, 40)).toEqual({ 0: 1.6, 1: 1.3 });
  });

  it("opens production at the first roll's rate rather than climbing from zero", () => {
    const data = getAnalysisChartData(analysis, "production");

    expect(getAnalysisValueAt(data, 0)).toEqual({ 0: 0.3, 1: 0.5 });
    expect(getAnalysisValueAt(data, 9)).toEqual({ 0: 0.14, 1: 0.22 });
  });

  it("has nothing to draw before any roll is linked to the replay", () => {
    expect(getAnalysisChartData(null)).toEqual([]);
    expect(getAnalysisChartData({ players: [{ id: "0" }], rolls: [] })).toEqual([]);
  });
});
