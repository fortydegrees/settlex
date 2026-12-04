import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { PostgameResultsButton } from "../PostgameResultsButton";

// app/ui buttons are JSX in .js files, which this runner does not parse.
vi.mock("../../../../ui/Button", () => ({
  Button: ({ children, size, variant, ...props }) => React.createElement("button", props, children),
}));
vi.mock("../../../../ui/GlassPillButton", () => ({
  GlassPillButton: ({ children, size, pending, pendingLabel, ...props }) => React.createElement("button", props, children),
}));

const render = (props) =>
  renderToStaticMarkup(React.createElement(PostgameResultsButton, { onShow: () => {}, ...props }));

describe("PostgameResultsButton", () => {
  it("offers one Results action and nothing else when the replay is ready", () => {
    const html = render();
    expect(html).toContain('aria-label="Open game results"');
    expect(html.match(/<button/g)).toHaveLength(1);
    expect(html).not.toContain('role="status"');
  });

  it("offers direct Stats and Lobbies actions from the finished board", () => {
    const html = render({ onShowStats: () => {}, onLobby: () => {} });
    expect(html.match(/<button/g)).toHaveLength(3);
    expect(html).toContain('aria-label="Open match stats"');
    expect(html).toContain("Lobbies");
  });

  it("reports that the queued replay is still being prepared", () => {
    const html = render({ replayStatus: "loading" });
    expect(html).toContain('role="status"');
    expect(html.match(/<button/g)).toHaveLength(1);
  });

  it("offers a retry when the queued replay failed to load", () => {
    const html = render({ replayStatus: "error", onRetry: () => {} });
    expect(html).toContain('role="status"');
    expect(html.match(/<button/g)).toHaveLength(2);
  });
});
