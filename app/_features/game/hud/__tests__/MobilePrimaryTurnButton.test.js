import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MobilePrimaryTurnButton } from "../MobilePrimaryTurnButton";

const render = props => renderToStaticMarkup(React.createElement(MobilePrimaryTurnButton, props));

describe("mobile turn button", () => {
  it("keeps the regular game on hold and exposes a one-tap alternative", () => {
    const end = { mode: "endTurn", canEnd: true };
    const regular = render(end);
    expect(regular).toContain('aria-label="Hold to end turn"');
    expect(regular).toContain('data-hold-to-confirm="true"');
    expect(regular).not.toContain("disabled");
    expect(render({ ...end, holdToEndTurn: true })).toEqual(regular);

    const tap = render({ ...end, holdToEndTurn: false });
    expect(tap).toContain('aria-label="End turn"');
    expect(tap).not.toContain("data-hold-to-confirm");
    expect(tap).not.toContain("mobile-primary-turn-button__hold");
    expect(tap).not.toContain("disabled");
  });

  it.each([true, false])("respects move availability and pending actions with hold %s", holdToEndTurn => {
    const end = { mode: "endTurn", holdToEndTurn };
    expect(render(end)).toContain("disabled");
    expect(render({ ...end, canEnd: true, isBusy: true })).toContain("disabled");
    const roll = render({ mode: "roll", canRoll: true, holdToEndTurn });
    expect(roll).toContain('aria-label="Roll dice"');
    expect(roll).not.toContain("data-hold-to-confirm");
    expect(roll).not.toContain("disabled");
    expect(render({ mode: "inactive", holdToEndTurn })).toBe("");
  });
});
