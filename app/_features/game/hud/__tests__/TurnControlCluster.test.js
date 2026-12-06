import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  TurnControlCluster,
  TurnStatusStrip,
} from "../TurnControlCluster";

const timerSnapshot = {
  kind: "turn",
  remainingMs: 38_000,
  receivedAtMs: 1_000,
  serverDelayMs: 0,
};

beforeEach(() => {
  vi.spyOn(Date, "now").mockReturnValue(1_000);
});

afterEach(() => {
  vi.restoreAllMocks();
});

function renderCluster(props) {
  return renderToStaticMarkup(
    React.createElement(TurnControlCluster, {
      mode: "roll",
      statusText: "Roll dice",
      timerSnapshot,
      showTimer: true,
      timerStatusType: "playing",
      timerStatusKind: "your_turn",
      rollContent: React.createElement("span", { "data-roll": true }, "dice"),
      ...props,
    })
  );
}

function renderStatus(props) {
  return renderToStaticMarkup(
    React.createElement(TurnStatusStrip, {
      mode: "roll",
      statusText: "Roll dice",
      timerSnapshot,
      showTimer: true,
      timerStatusType: "playing",
      timerStatusKind: "your_turn",
      ...props,
    })
  );
}

describe("TurnControlCluster", () => {
  it("renders compact bottom status and dice controls in roll mode", () => {
    const html = renderCluster();

    expect(html).toContain("Roll dice");
    expect(html).toContain("0:38");
    expect(html).toContain("data-roll");
    expect(html).toContain('aria-label="Roll dice"');
    expect(html).toContain('aria-label="End turn unavailable"');
    expect(html).toContain('data-turn-control-mode="roll"');
  });

  it("renders the passive status/timer strip separately", () => {
    const html = renderStatus();

    expect(html).toContain("Roll dice");
    expect(html).toContain("0:38");
    expect(html).toContain('data-turn-status-mode="roll"');
  });

  it("removes the timer segment from the status strip when the timer is hidden", () => {
    const html = renderStatus({
      showTimer: false,
      timerSnapshot: null,
      statusText: "Move robber",
    });

    expect(html).toContain("Move robber");
    expect(html).not.toContain("0:38");
  });

  it("highlights the timer segment when time is nearly gone", () => {
    const html = renderStatus({
      timerSnapshot: {
        ...timerSnapshot,
        remainingMs: 5_000,
      },
    });

    expect(html).toContain("0:05");
    expect(html).toContain('data-low-timer="true"');
  });

  it("keeps the discard countdown and disabled turn commands visible together", () => {
    const html = renderCluster({ mode: "inactive", statusText: "Discard", timerStatusType: "discarding", timerStatusKind: "discard_self" });
    expect(html).toContain('aria-label="Discard countdown"');
    expect(html).toContain('data-low-timer="false"');
    expect(html).toContain("0:38");
    expect(html).toContain('aria-label="End turn unavailable"');
  });

  it("renders the end-turn button shell in end-turn mode", () => {
    const html = renderCluster({
      mode: "endTurn",
      statusText: "Your turn",
    });

    expect(html).toContain('data-turn-control-mode="endTurn"');
    expect(html).toContain('aria-label="End turn"');
    expect(html).toContain('aria-label="Dice result"');
    expect(html).toContain('data-turn-status-mode="endTurn"');
  });

  it("shows the replayed roll and status as information, with no turn commands", () => {
    const html = renderCluster({
      mode: "replay",
      statusText: "Ada is moving the robber",
      timerSnapshot: null,
      showTimer: false,
    });

    expect(html).toContain("Ada is moving the robber");
    expect(html).toContain("data-roll");
    expect(html).not.toContain("<button");
  });

  it("keeps the button footprint disabled in inactive mode", () => {
    const clusterHtml = renderCluster({
      mode: "inactive",
    });
    const statusHtml = renderStatus({
      mode: "inactive",
      statusText: "Place road",
    });

    expect(clusterHtml).toContain('data-turn-control-mode="inactive"');
    expect(clusterHtml).toContain("disabled");
    expect(clusterHtml).toContain('aria-label="Dice result"');
    expect(clusterHtml).toContain('aria-label="End turn unavailable"');
    expect(statusHtml).toContain("Place road");
    expect(statusHtml).toContain('data-turn-status-mode="inactive"');
  });

  it("reads whose turn it is before what happens now", () => {
    const html = renderStatus({
      mode: "inactive",
      statusText: "Ben is rolling",
      statusLines: {
        owner: { text: "Ben's turn", isViewer: false, playerId: "1" },
        step: { text: "Waiting for their roll", tone: "default" },
      },
    });

    expect(html.indexOf("Ben&#x27;s turn")).toBeGreaterThan(-1);
    expect(html.indexOf("Ben&#x27;s turn")).toBeLessThan(html.indexOf("Waiting for their roll"));
    expect(html).toContain('data-turn-owner="other"');
    expect(html).not.toContain("Ben is rolling");
  });

  it("marks a step you must take on their turn", () => {
    const html = renderStatus({
      statusLines: {
        owner: { text: "Ben's turn", isViewer: false, playerId: "1" },
        step: { text: "You: discard 5", tone: "act" },
      },
    });

    expect(html).toContain('data-step-tone="act"');
  });

  it("keeps a replay's single descriptive line", () => {
    const html = renderCluster({
      mode: "replay",
      statusText: "Ada is moving the robber",
      statusLines: { owner: { text: "Ada's turn", isViewer: false, playerId: "0" }, step: { text: "Moving the robber" } },
      showTimer: false,
      timerSnapshot: null,
    });

    expect(html).toContain("Ada is moving the robber");
    expect(html).not.toContain("Ada&#x27;s turn");
  });

  it("shows no dice before the first roll of the game", () => {
    const html = renderCluster({ mode: "inactive", diceSeat: "hidden" });

    expect(html).not.toContain("data-roll");
    expect(html).toContain('aria-label="End turn unavailable"');
  });

  it("fades last turn's faces but keeps this turn's roll readable", () => {
    expect(renderCluster({ mode: "inactive", diceTone: "stale" })).toContain('data-dice-tone="stale"');
    expect(renderCluster({ mode: "endTurn", diceTone: "fresh" })).toContain('data-dice-tone="fresh"');
    expect(renderCluster({ mode: "roll" })).toContain('data-dice-tone="live"');
  });
});
