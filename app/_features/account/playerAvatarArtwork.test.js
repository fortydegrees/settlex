import { existsSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ProfileAvatar } from "../profile/ProfileParts";
import { EMOJI_OPTIONS } from "./playerIdentityStorage";
import { LEGACY_GUEST_AVATAR_EMOJI } from "../../../lib/shared/playerIdentity";
import sheets from "./fluentAvatars.json";
import groups from "./emojiData.json";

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

  it.each([LEGACY_GUEST_AVATAR_EMOJI, "🤖"])("uses local artwork for the %s avatar", (emoji) => {
    const sources = imageSources(avatar(emoji));
    expect(sources).toHaveLength(1);
    expect(sources).not.toEqual(imageSources(avatar("😀")));
    expect(existsSync(`public${sources[0]}`)).toBe(true);
  });

  it("ships distinct Fluent artwork for complete sequences in the catalogue", () => {
    const symbols = Object.values(sheets).flat();
    const choices = new Set(Object.values(groups).flat().map(([value]) => value.replaceAll("\uFE0F", "")));
    expect(new Set(symbols).size).toBe(symbols.length);
    expect(symbols.every((symbol) => choices.has(symbol))).toBe(true);
    for (const sheet of Object.keys(sheets)) {
      expect(existsSync(`public/svgs/avatars/fluent/${sheet}.webp`)).toBe(true);
    }
    for (const symbol of ["🦊", "👩🏽‍🚀", "👩‍🚀", "❤️"]) expect(avatar(symbol)).toContain("/svgs/avatars/fluent/");
    expect(avatar("👩🏽‍🚀")).not.toEqual(avatar("👩‍🚀"));
    expect(avatar("❤️")).toEqual(avatar("❤"));
  });

  it("keeps the original symbol when Fluent has no matching artwork", () => {
    const html = avatar("🇬🇧");
    expect(imageSources(html)).toEqual([]);
    expect(html).toContain("🇬🇧");
  });
});
