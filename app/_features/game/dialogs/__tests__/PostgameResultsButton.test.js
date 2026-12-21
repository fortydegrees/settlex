import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { PostgameResultsButton } from "../PostgameResultsButton";

// app/ui buttons are JSX in .js files, which this runner does not parse.
vi.mock("../../../../ui/Button", () => ({
  Button: ({ children, size, variant, ...props }) => React.createElement("button", props, children),
}));
vi.mock("../../../../ui/Tooltip", () => ({
  Tooltip: ({ children }) => children,
  TooltipProvider: ({ children }) => children,
}));

const render = (props) =>
  renderToStaticMarkup(React.createElement(PostgameResultsButton, { onShow: () => {}, ...props }));

describe("PostgameResultsButton", () => {
  it("shows just Results when no other actions are available", () => {
    const html = render();
    expect(html).toContain('aria-label="Open game results"');
    expect(html.match(/<button/g)).toHaveLength(1);
    expect(html).not.toContain('role="status"');
  });

  it("omits the stats shortcut when there is no stats action", () => {
    const html = render({ onExit: () => {} });
    expect(html.match(/<button/g)).toHaveLength(2);
    expect(html).toMatch(/aria-label="Open game results".*aria-haspopup="dialog".*>Exit</);
    expect(html.match(/aria-haspopup="dialog"/g)).toHaveLength(1);
    expect(html).not.toContain("Open match stats");
  });

  it("labels both review actions and keeps home separate from the dialogs", () => {
    const html = render({ onStats: () => {}, onExit: () => {} });
    expect(html.match(/<button/g)).toHaveLength(3);
    expect(html.match(/aria-haspopup="dialog"/g)).toHaveLength(2);
    expect(html).toMatch(/aria-label="Open game results".*aria-label="Open match stats".*>Exit</);
    for (const label of ["Results", "Stats", "Exit"]) {
      expect(html).toContain(`>${label}<`);
    }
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
