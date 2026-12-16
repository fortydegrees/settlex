import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NumberTokenFace } from "../NumberTokenFace";

describe("board number artwork", () => {
  it.each([[2, 1], [3, 2], [4, 3], [5, 4], [6, 5], [8, 5], [9, 4], [10, 3], [11, 2], [12, 1]])(
    "keeps the number %i and its %i probability dots accessible without a font",
    (number, count) => {
      const face = renderToStaticMarkup(<NumberTokenFace number={number} />);
      expect(face).toContain('role="img"');
      expect(face).toContain(`aria-label="${number}, ${count} ${count === 1 ? "pip" : "pips"}"`);
      expect(face).toContain(`fill="${count === 5 ? "#dc2626" : "#000"}"`);
      expect(face).toContain("<path");
      expect(face).not.toContain("<text");
    }
  );

  it("keeps zero on the missing page without giving it probability dots", () => {
    const zero = renderToStaticMarkup(<NumberTokenFace number={0} />);
    expect(zero).toContain('aria-label="0"');
    expect(zero).not.toContain("<text");
  });
});
