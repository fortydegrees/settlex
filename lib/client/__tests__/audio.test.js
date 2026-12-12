import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { unstable_getResponseFromNextConfig } from "next/experimental/testing/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import nextConfig from "../../../next.config.js";

const cachePolicy = async (path) => {
  const response = await unstable_getResponseFromNextConfig({
    url: `http://localhost${path}`, nextConfig
  });
  return response.headers.get("cache-control");
};

describe("sound URL caching", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("only marks URLs for the matching MP3 content immutable", async () => {
    vi.stubEnv("NEXT_PUBLIC_SETTLEHEX_SOUND_VERSIONS", nextConfig.env.NEXT_PUBLIC_SETTLEHEX_SOUND_VERSIONS);
    const { soundUrl } = await import("../audio.js");
    for (const src of ["/sounds/road.mp3", "/sounds/button-sounds/hi75-soft.mp3"]) {
      const bytes = readFileSync(new URL(`../../../public${src}`, import.meta.url));
      const version = createHash("sha256").update(bytes).digest("hex").slice(0, 16);
      expect(soundUrl(src)).toBe(`${src}?v=${version}`);
      expect(await cachePolicy(soundUrl(src))).toBe("public, max-age=31536000, immutable");
      expect(await cachePolicy(src)).toBeNull();
      expect(await cachePolicy(`${src}?v=0000000000000000`)).toBeNull();
    }
    expect(soundUrl("blob:local-preview")).toBe("blob:local-preview");
    expect(soundUrl("/sounds/custom.mp3?v=mine")).toBe("/sounds/custom.mp3?v=mine");
  });
});
