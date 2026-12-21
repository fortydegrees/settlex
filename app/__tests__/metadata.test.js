import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  ABOUT_METADATA,
  HOME_METADATA,
  LEADERBOARD_METADATA,
  LOBBIES_METADATA,
  SITE_METADATA,
  createGameHistoryMetadata,
  createLobbyMetadata,
  createMatchMetadata,
  createProfileMetadata,
  createRobotsMetadata,
  createSitemapEntries,
} from "../metadata.js";

describe("SettleHex search and link previews", () => {
  it("keeps a shorter social pitch separate from the search result and scopes the home URL to home", () => {
    expect(SITE_METADATA.metadataBase.href).toBe("https://settlehex.com/");
    expect(SITE_METADATA.alternates?.canonical).toBeUndefined();
    expect(SITE_METADATA.openGraph?.url).toBeUndefined();
    expect(SITE_METADATA.title.default).toMatch(/1v1 Catan.*SettleHex/);
    expect(HOME_METADATA.openGraph.title).not.toBe(SITE_METADATA.title.default);
    expect(HOME_METADATA.openGraph.description.length).toBeLessThan(SITE_METADATA.description.length);
    expect(ABOUT_METADATA.title.absolute).toMatch(/how to play.*1v1.*SettleHex/i);
  });

  it("uses a single versioned JPEG whose URL changes with its contents", () => {
    const [image] = HOME_METADATA.openGraph.images;
    expect(image).toMatchObject({
      width: 1200, height: 630, type: "image/jpeg", alt: expect.stringMatching(/SettleHex.*board/i),
    });
    const bytes = readFileSync(join(process.cwd(), "public", image.url));
    const version = createHash("sha256").update(bytes).digest("hex").slice(0, 12);
    expect(image.url).toContain(version);
    expect(bytes.subarray(0, 3)).toEqual(Buffer.from([0xff, 0xd8, 0xff]));
  });

  it("sets distinct page identities and keeps both card formats in sync", () => {
    const pages = [
      ["/", HOME_METADATA],
      ["/about", ABOUT_METADATA],
      ["/leaderboard", LEADERBOARD_METADATA],
      ["/lobbies", LOBBIES_METADATA],
      ["/lobby/example", createLobbyMetadata("example")],
      ["/g/example", createMatchMetadata("example")],
      ["/u/A%20B", createProfileMetadata("A B")],
      ["/u/A%20B/games", createGameHistoryMetadata("A B")],
    ];
    const [image] = HOME_METADATA.openGraph.images;
    const titles = new Set();
    const descriptions = new Set();
    for (const [url, page] of pages) {
      expect(page.alternates.canonical).toBe(url);
      expect(page.openGraph).toMatchObject({
        type: "website", siteName: "SettleHex", url, images: [image],
      });
      expect(page.twitter).toMatchObject({
        card: "summary_large_image",
        title: page.openGraph.title,
        description: page.openGraph.description,
        images: [{ url: image.url, alt: image.alt }],
      });
      titles.add(page.openGraph.title);
      descriptions.add(page.openGraph.description);
    }
    expect(titles.size).toBe(pages.length);
    expect(descriptions.size).toBe(pages.length);
  });

  it("invites friends to lobbies and describes games without promising an open seat", () => {
    const id = "room/1?player=private";
    const lobby = createLobbyMetadata(id);
    const game = createMatchMetadata(id);
    expect(lobby.openGraph.title).toMatch(/join/i);
    expect(game.openGraph.title).toMatch(/watch/i);
    expect(game.openGraph.description).toMatch(/replay/i);
    for (const [prefix, page] of [["lobby", lobby], ["g", game]]) {
      expect(page.openGraph.url).toBe(`/${prefix}/room%2F1%3Fplayer%3Dprivate`);
      expect(page.alternates.canonical).toBe(page.openGraph.url);
      expect(page.openGraph.title + page.openGraph.description).not.toContain("private");
      expect(page.robots).toEqual({ index: false, follow: false });
    }
    expect(LOBBIES_METADATA.robots).toEqual({ index: false, follow: false });
  });

  it("lets crawlers read noindex pages and only lists the homepage and guide in the sitemap", () => {
    const { rules, sitemap } = createRobotsMetadata();
    expect(rules.userAgent).toBe("*");
    expect(rules.allow).toContain("/");
    expect(rules.disallow).toEqual(["/api/", "/dev/", "/catana/dev/"]);
    expect(sitemap).toBe("https://settlehex.com/sitemap.xml");
    expect(createSitemapEntries()).toEqual([
      { url: "https://settlehex.com/" },
      { url: "https://settlehex.com/about" },
    ]);
  });
});
