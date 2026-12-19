import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { FeedTokenRow } from "../FeedTokenRow";
import { ResourceDisplayContext } from "../../hud/resourceDisplay";

describe("FeedTokenRow", () => {
  it.each([
    ["cards", "/svgs/cards/resource/card_wood.svg"],
    ["icons", "/svgs/palette-themes/emoji/icon_wood.svg"],
  ])("shows single and grouped resources as %s while keeping tile destinations recognisable", (display, src) => {
    const render = token => renderToStaticMarkup(
      React.createElement(ResourceDisplayContext.Provider, { value: display },
        React.createElement(FeedTokenRow, { token, themeId: "emoji" }))
    );
    for (const cluster of [undefined, "first", "next"]) {
      const wood = render({ kind: "resource", resource: "Wood", cluster });
      expect(wood).toContain(src);
      expect(wood).toContain('alt="Wood"');
    }
    expect(render({ kind: "tileDestination", resource: "Wood", number: 11 }))
      .toContain("/svgs/palette-themes/emoji/icon_wood.svg");
  });

  it("renders a dev-card token with the shipped card art and readable label", () => {
    const markup = renderToStaticMarkup(
      React.createElement(FeedTokenRow, {
        token: {
          kind: "devCard",
          cardType: "yearOfPlenty",
          label: "Year of Plenty"
        }
      })
    );

    expect(markup).toContain(
      'src="/svgs/cards/development/year_of_plenty.svg"'
    );
    expect(markup).toContain("Year of Plenty");
    expect(markup).toContain('draggable="false"');
  });

  it("renders a robber tile destination as one resource-and-number token", () => {
    const markup = renderToStaticMarkup(
      React.createElement(FeedTokenRow, {
        token: { kind: "tileDestination", resource: "Wood", number: 11 },
        themeId: "emoji"
      })
    );

    expect(markup).toContain(
      'src="/svgs/palette-themes/emoji/icon_wood.svg"'
    );
    expect(markup).toContain('aria-label="Wood tile, number 11"');
    expect(markup).toContain(">11<");
  });
});

 it("renders a desert hex without a fabricated number", () => {
  const markup = renderToStaticMarkup(React.createElement(FeedTokenRow, {
    token: { kind: "tileDestination", resource: "Desert", number: null }, themeId: "emoji"
  }));
  expect(markup).toContain('aria-label="Desert tile"');
  expect(markup).not.toContain('>0<');
  expect(markup).not.toContain('>NaN<');
});
