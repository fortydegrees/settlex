import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { FeedPanel } from "../FeedPanel";

describe("FeedPanel", () => {
  it("renders the shared shell markup for rows", () => {
    const markup = renderToStaticMarkup(
      React.createElement(FeedPanel, {
        title: "Inbox",
        rows: [{ key: "row-1", label: "Hello" }],
        renderRow: (row) => React.createElement("span", null, row.label),
      })
    );

    expect(markup).toContain("Inbox");
    expect(markup).toContain('data-allow-interaction="true"');
    expect(markup).toContain("feed-panel-scroll");
    expect(markup).toContain("feed-panel-fade");
    expect(markup).toContain("feed-panel-entry");
    expect(markup).toContain("Hello");
  });

  it("renders footer content inside the same panel shell", () => {
    const markup = renderToStaticMarkup(
      React.createElement(FeedPanel, {
        title: "Inbox",
        rows: [{ key: "row-1", label: "Hello" }],
        renderRow: (row) => React.createElement("span", null, row.label),
        footer: React.createElement(
          "form",
          { "data-footer": "true" },
          React.createElement("input", {
            type: "text",
            placeholder: "Message…",
          })
        ),
      })
    );

    expect(markup).toContain("Hello");
    expect(markup).toContain('data-footer="true"');
    expect(markup).toContain('placeholder="Message…"');
  });

  it("marks the title bar as non-selectable", () => {
    const markup = renderToStaticMarkup(
      React.createElement(FeedPanel, {
        title: "Inbox",
        rows: [{ key: "row-1", label: "Hello" }],
        renderRow: (row) => React.createElement("span", null, row.label),
      })
    );

    expect(markup).toContain("select-none");
  });

  it("marks the active row for replay scrolling", () => {
    const markup = renderToStaticMarkup(
      React.createElement(FeedPanel, {
        rows: [{ key: "row-1", label: "Hello" }],
        activeRowKey: "row-1",
        renderRow: (row) => React.createElement("span", null, row.label),
      })
    );

    expect(markup).toContain('data-feed-row-active="true"');
  });

  it("highlights a single item inside the selected replay group", () => {
    const markup = renderToStaticMarkup(
      React.createElement(FeedPanel, {
        rows: [{ key: "roll", items: ["dice", "gain"] }, { key: "build", items: ["road"] }],
        activeRowKey: "roll",
        activeItemKey: "gain",
        renderRow: (row, index, activeItem) => row.items.map(key =>
          React.createElement("span", { key, "aria-current": activeItem === key ? "step" : undefined }, key)
        ),
      })
    );
    expect(markup.match(/data-feed-row-active="true"/g)).toHaveLength(1);
    expect(markup.match(/aria-current="step"/g)).toHaveLength(1);
    expect(markup).toContain('<span aria-current="step">gain</span>');
    expect(markup).toContain('<span>road</span>');
  });

  it("ignores unsupported raw children content", () => {
    const markup = renderToStaticMarkup(
      React.createElement(
        FeedPanel,
        {
          title: "Inbox",
          rows: [],
        },
        React.createElement("span", null, "should not render")
      )
    );

    expect(markup).toContain("Inbox");
    expect(markup).not.toContain("should not render");
  });
});
