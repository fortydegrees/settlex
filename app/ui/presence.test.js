import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Presence } from "./Presence";
import { mergePresenceKeys, nextPresenceStage, settlePresenceStage } from "./presenceStage";

describe("presence stages", () => {
  it("enters from closed, settles open, exits and settles closed", () => {
    let stage = nextPresenceStage("closed", true);
    expect(stage).toBe("entering");
    stage = settlePresenceStage(stage);
    expect(stage).toBe("open");
    stage = nextPresenceStage(stage, false);
    expect(stage).toBe("exiting");
    expect(settlePresenceStage(stage)).toBe("closed");
  });

  it("re-enters if shown again mid-exit, and never exits from closed", () => {
    expect(nextPresenceStage("exiting", true)).toBe("entering");
    expect(nextPresenceStage("closed", false)).toBe("closed");
    expect(nextPresenceStage("open", true)).toBe("open");
    expect(settlePresenceStage("open")).toBe("open");
  });
});

describe("live list presence", () => {
  it("keeps exiting rows with their neighbours as another row arrives above them", () => {
    expect(mergePresenceKeys(["A", "B", "C", "D"], ["X", "A", "C"])).toEqual(["X", "A", "B", "C", "D"]);
  });

  it("retains the last rows until their exits settle and can reverse removal without duplicates", () => {
    const exiting = mergePresenceKeys(["A", "B"], []);
    expect(exiting).toEqual(["A", "B"]);
    expect(mergePresenceKeys(exiting, ["B"])).toEqual(["A", "B"]);
  });
});

describe("Presence", () => {
  const render = (props, child = "Lobby error") =>
    renderToStaticMarkup(React.createElement(Presence, props, child));

  it("renders shown content as open", () => {
    const html = render({ show: true, className: "x" });
    expect(html).toContain('data-open="true"');
    expect(html).toContain("Lobby error");
    expect(html).toContain("settlehex-ui-presence x");
  });

  it("renders nothing when it starts hidden", () => {
    expect(render({ show: false })).toBe("");
  });

  it("wraps content in a clipping body when it folds its height", () => {
    const html = render({ show: true, collapse: true });
    expect(html).toContain("settlehex-ui-presence-collapse");
    expect(html).toContain('<div class="settlehex-ui-presence-body">Lobby error</div>');
  });
});
