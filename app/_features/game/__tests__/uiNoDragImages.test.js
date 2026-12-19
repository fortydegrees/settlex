import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, it, expect } from "vitest";
import { FeedTokenRow } from "../feed/FeedTokenRow";
import { ResourceActionStrip } from "../hud/ResourceActionStrip";
import { ResourceDisplayContext } from "../hud/resourceDisplay";

const readFile = (relativePath) =>
  fs.readFileSync(path.resolve(process.cwd(), relativePath), "utf8");

describe("SettleHex UI images", () => {
  it("marks NextImage as non-draggable by default", () => {
    const contents = readFile("app/ui/NextImage.js");
    expect(contents).toMatch(/draggable\s*=\s*false/);
  });

  it("disables dragging on action dock icons", () => {
    const contents = readFile("app/_features/game/hud/ActionsDock/DockCard.js");
    expect(contents).toMatch(/<img[\s\S]*draggable=\{false\}/);
  });

  it("disables dragging on shared feed token resource icons", () => {
    const markup = renderToStaticMarkup(
      React.createElement(FeedTokenRow, {
        token: { kind: "resource", resource: "Wood" },
        themeId: "emoji",
      })
    );

    expect(markup).toContain('draggable="false"');
    expect(markup).toContain('title="Wood"');
  });

  it.each(["discard", "dev-yop", "dev-monopoly"])("uses non-draggable resource faces in %s", kind => {
    const current = {
      kind, selecting: true, count: 2, cards: ["Wood", "Ore"],
      canPick: () => true, selected: () => 0, bankCount: () => 5,
    };
    for (const display of ["icons", "cards"]) {
      const html = renderToStaticMarkup(
        React.createElement(ResourceDisplayContext.Provider, { value: display },
          React.createElement(ResourceActionStrip, { current, themeId: "emoji" }))
      );
      const faces = html.match(/<img\b[^>]*>/g);
      expect(faces).toHaveLength(kind === "discard" ? 2 : 5);
      for (const face of faces) {
        expect(face).toContain('draggable="false"');
        expect(face).toContain(display === "cards" ? "/cards/resource/card_" : "/emoji/icon_");
      }
    }
  });
});
