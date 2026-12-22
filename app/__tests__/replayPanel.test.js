import { describe, expect, it } from "vitest";
import {
  getReplayDiagnosticLines,
  isReplayChartOpen,
  getReplayMobileDockClassName,
  getReplayRailOffset,
  getSegmentedReplayPerspectiveOptions,
  shouldUseSegmentedReplayPerspective,
} from "../_features/replay/components/replayPanelLayout";

describe("score chart and hand clearance", () => {
  it("keeps the chart available but initially folded on short seated desktops", () => {
    const laptop = { width: 1280, height: 720, perspectiveId: "1" };
    expect(isReplayChartOpen(laptop)).toBe(false);
    expect(isReplayChartOpen({ ...laptop, preference: true })).toBe(true);
    expect(isReplayChartOpen({ ...laptop, height: 900 })).toBe(true);
    expect(isReplayChartOpen({ ...laptop, height: 900, preference: false })).toBe(false);
    expect(isReplayChartOpen({ ...laptop, perspectiveId: null })).toBe(true);
    expect(isReplayChartOpen({ ...laptop, width: 844, height: 390 })).toBe(true);
  });
});

describe("replay diagnostics", () => {
  const replayMetadata = {
    checkpoint: { label: "inputs" },
    warnings: ["Some recorded messages are not supported in the game log."],
  };
  const currentEvent = {
    annotation: { decision: { label: "Build road 12" }, notes: ["Bot considered 4 moves"] },
  };

  it("shows players none of the capture or analysis details", () => {
    expect(getReplayDiagnosticLines({ replayMetadata, currentEvent })).toEqual([]);
  });

  it("lists checkpoint, chosen move, warnings and notes when diagnostics are requested", () => {
    expect(
      getReplayDiagnosticLines({ replayMetadata, currentEvent, showDiagnostics: true })
    ).toEqual([
      "Checkpoint: inputs",
      "Chosen move: Build road 12",
      "Some recorded messages are not supported in the game log.",
      "Bot considered 4 moves",
    ]);
  });
});

const duel = [
  { id: "0", name: "Nora" },
  { id: "1", name: "Ilan" },
];

describe("replay perspective control", () => {
  it("puts the board between the two seats", () => {
    expect(
      getSegmentedReplayPerspectiveOptions(duel).map((option) => option.name)
    ).toEqual(["Nora", "Board", "Ilan"]);
  });

  it("still offers a board option when the roster is empty", () => {
    expect(getSegmentedReplayPerspectiveOptions([])).toEqual([
      { id: null, name: "Board" },
    ]);
  });

  it("segments a short-named duel", () => {
    expect(shouldUseSegmentedReplayPerspective(duel)).toBe(true);
  });

  it("keeps wide names in duel segments and uses the select for larger tables", () => {
    expect(
      shouldUseSegmentedReplayPerspective([
        { id: "0", name: "W".repeat(16) },
        { id: "1", name: "Ilan" },
      ])
    ).toBe(true);
    expect(
      shouldUseSegmentedReplayPerspective([...duel, { id: "2", name: "Ada" }])
    ).toBe(false);
  });
});

describe("replay seek rail geometry", () => {
  it("tracks the thumb centre rather than the raw percentage", () => {
    expect(getReplayRailOffset(0)).toBe("calc(0% + 8.5px)");
    expect(getReplayRailOffset(0.5)).toBe("calc(50% + 0px)");
    expect(getReplayRailOffset(1)).toBe("calc(100% + -8.5px)");
  });

  it("clamps out-of-range and unusable ratios", () => {
    expect(getReplayRailOffset(-2)).toBe(getReplayRailOffset(0));
    expect(getReplayRailOffset(4)).toBe(getReplayRailOffset(1));
    expect(getReplayRailOffset(Number.NaN)).toBe(getReplayRailOffset(0));
  });
});

describe("replay mobile dock placement", () => {
  it("stays in the bottom command-row layer for Board perspective", () => {
    const className = getReplayMobileDockClassName(null);
    expect(className).toContain(
      "bottom-[calc(0.6rem+env(safe-area-inset-bottom))]"
    );
    expect(className).not.toContain("17.375rem");
  });

  it("uses the same bottom layer for a seated player perspective", () => {
    const className = getReplayMobileDockClassName("1");
    expect(className).toContain(
      "bottom-[calc(0.6rem+env(safe-area-inset-bottom))]"
    );
    expect(className).toContain("pl-[6.25rem]");
    expect(className).toContain("min-[400px]:pl-[6.75rem]");
    expect(className).not.toContain("17.375rem");
  });
});
