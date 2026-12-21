import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { DesktopMetaDock, LeftMetaRail } from "../LeftMetaRail";

vi.mock("../../../../ui/Popover", () => ({ Popover: ({ triggerContent }) => triggerContent }));
vi.mock("../../../../ui/Tooltip", () => ({
  Tooltip: ({ children }) => children,
  TooltipProvider: ({ children }) => children,
}));
vi.mock("../GameLogPanel", () => ({
  GameLogPanel: ({ currentPlayerId, currentTurn }) => React.createElement("button", {
    "data-player": currentPlayerId, "data-turn": currentTurn,
  }, "Replay event"),
}));

describe("DesktopMetaDock interaction availability", () => {
  it("renders the desktop transcript only for a desktop feed layout", () => {
    const render = (isPhoneLayout) => renderToStaticMarkup(React.createElement(LeftMetaRail, { isPhoneLayout }));
    expect(render(false)).toContain('aria-label="Game feed"');
    expect(render(true)).not.toContain('aria-label="Game feed"');
  });
  it("only starts chat folded for a replay with no conversation", () => {
    const panel = (isReplay, chatMessages) => renderToStaticMarkup(
      React.createElement(DesktopMetaDock, { bgioProps: { isReplay, chatMessages } })
    ).match(/<div[^>]*id="desktop-meta-panel-chat"[^>]*>/)?.[0];
    expect(panel(true, [])).toContain("inert=");
    expect(panel(false, [])).not.toContain("inert=");
    expect(panel(true, [{ sender: "1", payload: "Hi" }])).not.toContain("inert=");
  });

  it("keeps an empty replay chat unavailable even with an open chat preference", () => {
    const render = (bgioProps) => renderToStaticMarkup(React.createElement(DesktopMetaDock, {
      bgioProps: { chatMessages: [], ...bgioProps }, initialOpenPanels: ["log", "chat"],
    }));
    const toggle = (html, id) => html.match(new RegExp(`<button[^>]*data-meta-feed-toggle="${id}"[^>]*>`))?.[0];
    const empty = render({ isReplay: true, replayChatUnavailable: true });
    expect(toggle(empty, "chat")).toContain('aria-disabled="true"');
    expect(toggle(empty, "chat")).toContain('aria-expanded="false"');
    expect(toggle(empty, "log")).toContain('aria-expanded="true"');
    expect(empty).not.toContain("No chat recorded for this game.");
    for (const props of [{ isReplay: false }, { isReplay: true, replayChatUnavailable: false }]) {
      const chat = toggle(render(props), "chat");
      expect(chat).not.toContain("aria-disabled");
      expect(chat).toContain('aria-expanded="true"');
    }
  });

  it.each(["log", "chat"])("makes the minimized %s panel inert", (panelId) => {
    const markup = renderToStaticMarkup(
      React.createElement(DesktopMetaDock, { initialOpenPanels: [] })
    );
    const panelTag = markup.match(
      new RegExp(`<div[^>]*id="desktop-meta-panel-${panelId}"[^>]*>`)
    )?.[0];

    expect(panelTag).toBeDefined();
    expect(panelTag).toContain('inert=""');
    expect(panelTag).toContain('aria-hidden="true"');
  });

  it.each(["log", "chat"])("keeps the open %s panel interactive", (panelId) => {
    const markup = renderToStaticMarkup(
      React.createElement(DesktopMetaDock, { initialOpenPanels: [panelId] })
    );
    const panelTag = markup.match(
      new RegExp(`<div[^>]*id="desktop-meta-panel-${panelId}"[^>]*>`)
    )?.[0];

    expect(panelTag).toBeDefined();
    expect(panelTag).not.toContain("inert=");
    expect(panelTag).not.toContain("aria-hidden=");
  });
});

it('uses the live log context even while the board is displaying an older turn', () => {
  const markup = renderToStaticMarkup(React.createElement(DesktopMetaDock, {
    bgioProps: { ctx: { phase: 'main', turn: 4, currentPlayer: '0' } },
    logContext: { phase: 'main', turn: 5, currentPlayer: '1' },
  }));
  expect(markup).toContain('data-player="1" data-turn="5"');
});
