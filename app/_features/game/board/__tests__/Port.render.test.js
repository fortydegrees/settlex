import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { getPortOwnerColor, Port } from "../Port";

describe("Port ownership colour", () => {
  const tile = { nodes: [0, 9] };
  const players = { "0": { color: "sky" }, "1": { color: "red" } };

  it.each([
    [0, "settlement", "0", "sky"],
    [9, "settlement", "1", "red"],
    [9, "city", "1", "red"]
  ])("uses the player at landing %s for a %s", (nodeId, type, ownerId, color) => {
    expect(getPortOwnerColor(tile, { [nodeId]: { type, ownerId } }, players)).toBe(color);
  });

  it("leaves a port neutral when only a neighbouring node is built on", () => {
    expect(getPortOwnerColor(tile, { 8: { type: "city", ownerId: "0" } }, players)).toBeUndefined();
  });
});

describe("Port rendering", () => {
  it("renders a specific-resource port marker with a 2:1 badge", () => {
    const markup = renderToStaticMarkup(
      React.createElement(Port, {
        coordinate: [0, 0, 0],
        size: 100,
        boardCenter: [500, 400],
        tile: { id: 19, direction: "EAST", resource: "Ore", nodes: [48, 49] },
        themeId: "emoji",
      })
    );

    expect(markup.match(/data-testid="port-layer"/g) ?? []).toHaveLength(1);
    expect(markup.match(/data-testid="port-marker"/g) ?? []).toHaveLength(1);
    expect(markup.match(/data-testid="port-badge"/g) ?? []).toHaveLength(1);
    expect(markup).toContain('src="/svgs/palette-themes/emoji/port_icon_ore.svg"');
    expect(markup).toContain(">2:1<");
    expect(markup.match(/data-testid="port-connector"/g) ?? []).toHaveLength(0);
  });

  it("renders a generic port with a 3:1 badge", () => {
    const markup = renderToStaticMarkup(
      React.createElement(Port, {
        coordinate: [0, 0, 0],
        size: 100,
        boardCenter: [500, 400],
        tile: { id: 20, direction: "WEST", resource: "Any", nodes: [24, 10] },
        themeId: "emoji",
      })
    );

    expect(markup.match(/data-testid="port-marker"/g) ?? []).toHaveLength(1);
    expect(markup.match(/data-testid="port-badge"/g) ?? []).toHaveLength(1);
    expect(markup.match(/data-testid="port-connector"/g) ?? []).toHaveLength(0);
    expect(markup).toContain('src="/svgs/palette-themes/emoji/port_icon_any.svg"');
    expect(markup).toContain(">3:1<");
  });
});
