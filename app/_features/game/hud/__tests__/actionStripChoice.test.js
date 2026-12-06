import { describe, expect, it } from "vitest";
import { chooseStripKind, nextLastLiveKind } from "../actionStripChoice";

const follow = (steps) => {
  let lastKind = null;
  return steps.map(([trade, resource]) => {
    lastKind = nextLastLiveKind(lastKind, { trade, resource });
    return chooseStripKind({ trade, resource, lastKind });
  });
};

describe("action strip choice", () => {
  it("shows the live action, trade first", () => {
    expect(follow([[true, false], [false, true], [true, true]])).toEqual(["trade", "resource", "trade"]);
  });

  it("keeps the closing view of the most recent action", () => {
    expect(follow([[true, false], [false, false]])).toEqual(["trade", "trade"]);
    expect(follow([[true, false], [false, false], [false, true], [false, false]]))
      .toEqual(["trade", "trade", "resource", "resource"]);
    expect(follow([[false, true], [false, false], [true, false], [false, false]]))
      .toEqual(["resource", "resource", "trade", "trade"]);
  });
});
