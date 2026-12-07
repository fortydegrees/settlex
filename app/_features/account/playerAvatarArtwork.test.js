import { existsSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ProfileAvatar } from "../profile/ProfileParts";
import { EMOJI_OPTIONS } from "./playerIdentityStorage";

const avatar = (emoji) => renderToStaticMarkup(createElement(ProfileAvatar, { emoji, color: "red" }));
const imageSources = (html) => [...html.matchAll(/<img\b[^>]*\bsrc="([^"]+)"/g)].map((match) => match[1]);

describe("player avatar artwork", () => {
  it("displays distinct local artwork for every saved picker choice", () => {
    const choices = EMOJI_OPTIONS.map((emoji) => imageSources(avatar(emoji)));

    expect(choices.every((sources) => sources.length === 1)).toBe(true);
    expect(new Set(choices.flat()).size).toBe(EMOJI_OPTIONS.length);
    choices.flat().forEach((source) => {
      expect(source).toMatch(/^\/svgs\/avatars\/.+\.svg$/);
      expect(existsSync(`public${source}`)).toBe(true);
    });
  });

  it("uses local artwork for the bot avatar", () => {
    const sources = imageSources(avatar("🤖"));
    expect(sources).toHaveLength(1);
    expect(existsSync(`public${sources[0]}`)).toBe(true);
  });

  it("keeps displaying older emoji that have no bundled artwork", () => {
    const html = avatar("🦊");
    expect(imageSources(html)).toEqual([]);
    expect(html).toContain("🦊");
  });
});
