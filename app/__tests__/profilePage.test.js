import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  notFound: () => { throw new Error("not found"); },
  redirect: (url) => { throw new Error(`redirect ${url}`); },
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("../ui/SegmentedControl", () => ({ SegmentedControl: () => null }));
// The page kit's Button and wordmark are .js files with JSX too.
vi.mock("../ui/Button", () => ({
  Button: ({ children, pending, pendingLabel, pendingFocusable, variant, size, ...props }) =>
    React.createElement("button", props, pending ? pendingLabel : children),
}));
vi.mock("../ui/DisplayText", () => ({ BrandWordmark: () => React.createElement("span", null, "SettleHex") }));
// The header's account control needs the browser session; a marker stands in.
vi.mock("../_features/account/SiteAccountMenu.jsx", () => ({
  SiteAccountControl: () => React.createElement("span", { "data-account-control": "" }),
}));

const { createProfilePage } = await import("../u/[username]/page-content.js");
const { createGameHistoryPage } = await import("../u/[username]/games/page-content.js");

const account = {
  id: "acct_ada",
  currentUsername: "Ada Lovelace",
  avatarEmoji: "🤠",
  avatarColor: "sky",
  createdAt: "2026-04-01T12:00:00.000Z",
};

const game = (index, overrides = {}) => ({
  archivedMatchId: `arch_${index}`,
  replayId: `rpl_${index}`,
  matchId: `match_${index}`,
  finishedAt: new Date(Date.UTC(2026, 10, 28 - index)).toISOString(),
  result: "win",
  opponent: { kind: "human", name: "Bea", username: "Bea", avatarEmoji: "🐢", avatarColor: "green" },
  score: { player: 10, opponent: 6 },
  turns: 31,
  durationMs: 34 * 60_000,
  ending: "points",
  ...overrides,
});

const summary = { totalGames: 12, wins: 7, losses: 5, winRate: 58, people: { games: 8, wins: 4 }, bots: { games: 4, wins: 3 } };
const profile = {
  account,
  summary,
  recentForm: ["win", "loss"],
  recentGames: [
    game(1),
    game(2, { result: "loss", durationMs: null, opponent: { kind: "bot", name: "Harbour", username: null } }),
    game(3, { opponent: { kind: "human", name: "Tidewater", username: null, avatarEmoji: "🌊", avatarColor: "teal" } }),
  ],
};

const render = async (Page, props) => renderToStaticMarkup(await Page(props));
const params = (username) => Promise.resolve({ username });

describe("public profile page", () => {
  it("looks up a numbered guest from the encoded profile and game history URLs", async () => {
    const guest = { ...profile, account: { ...profile.account, currentUsername: "Guest 4821" } };
    const getPublicProfile = vi.fn().mockResolvedValue(guest);
    const getPlayerGameHistory = vi.fn().mockResolvedValue({ ...guest, opponents: "all", total: 0, games: [] });
    const getViewerAccountId = async () => null;
    const route = { params: params("Guest%204821") };
    const html = await render(createProfilePage({ getPublicProfile, getViewerAccountId }), route);
    expect(getPublicProfile).toHaveBeenCalledWith("Guest 4821");
    expect(html).toContain('href="/u/Guest%204821/games"');
    await render(createGameHistoryPage({ getPlayerGameHistory, getViewerAccountId }), route);
    expect(getPlayerGameHistory).toHaveBeenCalledWith("Guest 4821", { opponents: undefined });
  });

  it("loads the profile by username and links each recent game to its replay", async () => {
    const getPublicProfile = vi.fn().mockResolvedValue(profile);
    const Page = createProfilePage({ getPublicProfile, getViewerAccountId: async () => null });
    const html = await render(Page, { params: params("Ada Lovelace") });

    expect(getPublicProfile).toHaveBeenCalledWith("Ada Lovelace");
    expect(html).toMatch(/<img\b[^>]*\bsrc="\/svgs\/avatars\/1f920\.svg"/);
    // Stored avatar colours are palette ids, resolved to the player palette.
    expect(html).toContain('data-avatar-color="sky"');
    expect(html).toContain('href="/g/match_1"');
    expect(html).toContain('href="/g/match_2"');
    expect(html).toContain('href="/u/Ada%20Lovelace/games"');
    expect(html).toContain("31 turns · 34 min");
    expect(html).toContain('aria-label="Last 2, newest first: won, lost"');
  });

  it("links people with a public profile, but not bots or removed accounts", async () => {
    const Page = createProfilePage({ getPublicProfile: async () => profile, getViewerAccountId: async () => null });
    const html = await render(Page, { params: params("Ada Lovelace") });

    expect(html).toContain('href="/u/Bea"');
    expect(html).not.toContain('href="/u/Harbour"');
    expect(html).not.toContain('href="/u/Tidewater"');
    expect(html).toContain("Tidewater");
    expect(html).toContain('aria-label="Replay: won 10–6 against Tidewater, ');
    // The replay link sits beside the name, never around it: no nested links.
    expect(html).not.toMatch(/<a [^>]*>(?:(?!<\/a>).)*<a /s);
  });

  it("adds owner-only actions only when the viewer owns the profile", async () => {
    const getPublicProfile = vi.fn().mockResolvedValue({ ...profile, summary: { ...summary, totalGames: 0 }, recentForm: [], recentGames: [] });
    const own = await render(createProfilePage({ getPublicProfile, getViewerAccountId: async () => "acct_ada" }), { params: params("Ada Lovelace") });
    const other = await render(createProfilePage({ getPublicProfile, getViewerAccountId: async () => "acct_bea" }), { params: params("Ada Lovelace") });

    expect(own).toContain('href="/account"');
    expect(own).toContain("Play a game");
    expect(other).not.toContain('href="/account"');
    expect(other).not.toContain("Play a game");
  });

  it("sends other casing and earlier names to the current name", async () => {
    // getPublicProfile finds the account by a name it used before.
    const Page = createProfilePage({ getPublicProfile: async () => profile, getViewerAccountId: async () => null });
    await expect(Page({ params: params("ada lovelace") })).rejects.toThrow("redirect /u/Ada%20Lovelace");
    await expect(Page({ params: params("OldAda") })).rejects.toThrow("redirect /u/Ada%20Lovelace");

    const History = createGameHistoryPage({ getPlayerGameHistory: async () => ({ ...profile, opponents: "bots", total: 0, games: [] }), getViewerAccountId: async () => null });
    await expect(History({ params: params("OldAda"), searchParams: Promise.resolve({ opponents: "bots" }) }))
      .rejects.toThrow("redirect /u/Ada%20Lovelace/games?opponents=bots");
  });

  it("puts the site account control in the header of the profile and history pages", async () => {
    const Profile = createProfilePage({ getPublicProfile: async () => profile, getViewerAccountId: async () => null });
    const History = createGameHistoryPage({
      getPlayerGameHistory: async () => ({ ...profile, opponents: "all", total: 0, games: [] }),
      getViewerAccountId: async () => null,
    });
    for (const html of [
      await render(Profile, { params: params("Ada Lovelace") }),
      await render(History, { params: params("Ada Lovelace"), searchParams: Promise.resolve({}) }),
    ]) {
      expect(html).toMatch(/<header[^>]*>[\s\S]*data-account-control[\s\S]*<\/header>/);
    }
  });

  it("shows a forfeit before the start without a score or turns", async () => {
    const forfeit = game(4, { result: "loss", started: false, score: { player: null, opponent: null }, turns: null, durationMs: null, ending: "disconnect" });
    const Page = createProfilePage({ getPublicProfile: async () => ({ ...profile, recentGames: [forfeit] }), getViewerAccountId: async () => null });
    const html = await render(Page, { params: params("Ada Lovelace") });
    expect(html).toContain("Before the start · Disconnect");
    expect(html).not.toContain("0–0");
  });

  it("is not found for an unknown username", async () => {
    const Page = createProfilePage({ getPublicProfile: async () => null, getViewerAccountId: async () => null });
    await expect(Page({ params: params("nobody") })).rejects.toThrow("not found");
  });

  it("names and links the profile when route params are asynchronous", async () => {
    const { generateMetadata } = await import("../u/[username]/page.js");
    expect(await generateMetadata({ params: params("Ada") }))
      .toMatchObject({ title: "Ada’s profile", alternates: { canonical: "/u/Ada" } });
  });
});

describe("game history page", () => {
  const history = (overrides = {}) => ({
    account,
    summary,
    opponents: "bots",
    pageSize: 2,
    total: 5,
    games: [game(3), game(40)],
    hasMore: true,
    nextCursor: "cursor_after_40",
    ...overrides,
  });

  it("renders the first page in the URL's filter, on the page kit, with older games loading in place", async () => {
    const getPlayerGameHistory = vi.fn().mockResolvedValue(history());
    const Page = createGameHistoryPage({ getPlayerGameHistory, getViewerAccountId: async () => null });
    const html = await render(Page, {
      params: params("Ada Lovelace"),
      searchParams: Promise.resolve({ page: "2", opponents: ["bots", "people"] }),
    });

    // Paging is "load more": the URL's page is ignored.
    expect(getPlayerGameHistory).toHaveBeenCalledWith("Ada Lovelace", { opponents: "bots" });
    expect(html).toContain('href="#page-content"');
    expect(html).toContain("Ada Lovelace’s games");
    expect(html).toContain('href="/g/match_3"');
    expect(html).toContain('href="/u/Ada%20Lovelace"');
    expect(html).toContain("Showing 2 of 5");
    expect(html).toContain("Load more");
    // Games from different months are grouped under their month.
    expect(html).toMatch(/aria-colspan="\d+"[^>]*>November 2026</);
    expect(html).toMatch(/aria-colspan="\d+"[^>]*>October 2026</);
  });

  it("stops offering older games when the server says there are none, whatever the count", async () => {
    // A count read when the page opened can be stale; only hasMore decides.
    const Page = createGameHistoryPage({
      getPlayerGameHistory: async () => history({ total: 7, hasMore: false, nextCursor: null }),
      getViewerAccountId: async () => null,
    });
    const html = await render(Page, { params: params("Ada Lovelace"), searchParams: Promise.resolve({}) });
    expect(html).toContain("Showing all 2 results");
    expect(html).not.toContain("Load more");
  });

  it("says when a filter has no games and offers a first game only to the owner", async () => {
    const empty = { summary: { ...summary, totalGames: 0, wins: 0 }, total: 0, games: [] };
    const renderFor = (viewer, overrides) =>
      render(createGameHistoryPage({ getPlayerGameHistory: async () => history(overrides), getViewerAccountId: async () => viewer }), {
        params: params("Ada Lovelace"),
        searchParams: Promise.resolve({}),
      });

    expect(await renderFor(null, { total: 0, games: [] })).toContain("No finished games against bots yet");
    const own = await renderFor("acct_ada", empty);
    expect(own).toContain("Your games");
    expect(own).toContain("Play a game");
    expect(await renderFor("acct_bea", empty)).not.toContain("Play a game");
  });

  it("is not found for an unknown username", async () => {
    const Page = createGameHistoryPage({ getPlayerGameHistory: async () => null, getViewerAccountId: async () => null });
    await expect(Page({ params: params("nobody"), searchParams: Promise.resolve({}) })).rejects.toThrow("not found");
  });
});
