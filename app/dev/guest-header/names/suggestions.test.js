import { describe, expect, it } from "vitest";
import { normalizeUsername } from "../../../../lib/server/accounts/normalizeUsername.js";
import { DEFAULT_AVATAR_EMOJI } from "../../../../lib/shared/playerIdentity.js";
import sheets from "../../../_features/account/fluentAvatars.json";
import { createNameRoller, suggestions } from "./suggestions";

const artwork = new Set([DEFAULT_AVATAR_EMOJI, ...Object.values(sheets).flat()]);

const entries = Object.values(suggestions).flat();

describe("mixed guest names", () => {
  it("uses distinct, short names and bundled avatar artwork across the whole pool", () => {
    expect(new Set(entries.map(({ name }) => name.toLowerCase())).size).toBe(entries.length);
    for (const { name, emoji } of entries) {
      expect(normalizeUsername(name)).toBe(name);
      expect(name).toMatch(/^[A-Za-z]{1,12}$/);
      expect(artwork.has(emoji)).toBe(true);
    }
  });

  it.each([
    ["SneakyWolf", "🐺"], ["MapleOtter", "🦦"], ["OtterScout", "🦦"],
    ["LuckySheep", "🐑"], ["CedarKnight", "🛡"], ["GotAnyOre", "🪨"],
  ])("pairs %s with its avatar", (name, emoji) => {
    expect(entries.find((item) => item.name === name)?.emoji).toBe(emoji);
  });

  it("mixes every style once per round", () => {
    const roll = createNameRoller({ random: () => 0 });
    const page = Array.from({ length: 18 }, () => roll());
    expect(new Set(page.map(({ name }) => name)).size).toBe(18);
    for (let start = 0; start < page.length; start += 6) {
      const names = page.slice(start, start + 6).map(({ name }) => name);
      for (const pool of Object.values(suggestions)) {
        expect(pool.filter(({ name }) => names.includes(name))).toHaveLength(1);
      }
    }
  });

  it("avoids the previous page and the other player's name regardless of case", () => {
    const first = createNameRoller({ random: () => 0 });
    const previous = Array.from({ length: 18 }, () => first().name.toUpperCase());
    const blocked = [...previous, "acornbeaver", "ACORNBEE"];
    const draw = createNameRoller({ random: () => 0, exclude: blocked });
    const next = Array.from({ length: 18 }, () => draw().name.toUpperCase());
    for (const name of next) {
      expect(blocked.map((value) => value.toUpperCase())).not.toContain(name);
    }
  });
});
