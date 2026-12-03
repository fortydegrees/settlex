import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  notFound: () => { throw new Error("not found"); },
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
// The filter is a client control over SegmentedControl (JSX in a .js file the
// node test runner cannot load); this suite covers the server-rendered page.
vi.mock("../_features/profile/GameHistoryFilter.jsx", () => ({ GameHistoryFilter: () => null }));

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
  it("loads the profile by username and links each recent game to its replay", async () => {
    const getPublicProfile = vi.fn().mockResolvedValue(profile);
    const Page = createProfilePage({ getPublicProfile, getViewerAccountId: async () => null });
    const html = await render(Page, { params: params("Ada Lovelace") });

    expect(getPublicProfile).toHaveBeenCalledWith("Ada Lovelace");
    expect(html).toContain("🤠");
    // Stored avatar colours are palette ids, resolved to the player palette.
    expect(html).toContain('data-avatar-color="sky"');
    expect(html).toContain('href="/g/match_1"');
    expect(html).toContain('href="/g/match_2"');
    expect(html).toContain('href="/u/Ada%20Lovelace/games"');
    expect(html).toContain("31 turns · 34 min");
    expect(html).toContain('aria-label="Last 2, newest first: won, lost"');
  });

  it("links people with a public profile, but not bots or guests", async () => {
    const Page = createProfilePage({ getPublicProfile: async () => profile, getViewerAccountId: async () => null });
    const html = await render(Page, { params: params("Ada Lovelace") });

    expect(html).toContain('href="/u/Bea"');
    expect(html).not.toContain('href="/u/Harbour"');
    expect(html).not.toContain('href="/u/Tidewater"');
    expect(html).toContain("Tidewater");
    expect(html).toContain('aria-label="Replay of the game against Tidewater, ');
  });

  it("adds owner-only actions only when the viewer owns the profile", async () => {
    const getPublicProfile = vi.fn().mockResolvedValue({ ...profile, summary: { ...summary, totalGames: 0 }, recentForm: [], recentGames: [] });
    const own = await render(createProfilePage({ getPublicProfile, getViewerAccountId: async () => "acct_ada" }), { params: params("Ada") });
    const other = await render(createProfilePage({ getPublicProfile, getViewerAccountId: async () => "acct_bea" }), { params: params("Ada") });

    expect(own).toContain('href="/account"');
    expect(own).toContain('href="/"');
    expect(other).not.toContain('href="/account"');
    expect(other).not.toContain('href="/"');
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
    page: 2,
    pageSize: 2,
    total: 5,
    pageCount: 3,
    games: [game(3), game(40)],
    ...overrides,
  });

  it("passes the page and filter from the URL and links neighbouring pages in that filter", async () => {
    const getPlayerGameHistory = vi.fn().mockResolvedValue(history());
    const Page = createGameHistoryPage({ getPlayerGameHistory, getViewerAccountId: async () => null });
    const html = await render(Page, {
      params: params("Ada Lovelace"),
      searchParams: Promise.resolve({ page: "2", opponents: ["bots", "people"] }),
    });

    expect(getPlayerGameHistory).toHaveBeenCalledWith("Ada Lovelace", { page: "2", opponents: "bots" });
    expect(html).toContain('href="/g/match_3"');
    expect(html).toContain('href="/u/Ada%20Lovelace/games?opponents=bots"');
    expect(html).toContain('href="/u/Ada%20Lovelace/games?opponents=bots&amp;page=3"');
    expect(html).toContain('href="/u/Ada%20Lovelace"');
    // Games from different months are grouped under their month.
    expect(html).toContain('aria-label="November 2026"');
    expect(html).toContain('aria-label="October 2026"');
  });

  it("offers the newest page when a page is past the end", async () => {
    const Page = createGameHistoryPage({
      getPlayerGameHistory: async () => history({ page: 9, games: [] }),
      getViewerAccountId: async () => null,
    });
    const html = await render(Page, { params: params("Ada Lovelace"), searchParams: Promise.resolve({ page: "9" }) });
    expect(html).toContain('href="/u/Ada%20Lovelace/games?opponents=bots"');
    expect(html).not.toContain('href="/g/');
  });

  it("is not found for an unknown username", async () => {
    const Page = createGameHistoryPage({ getPlayerGameHistory: async () => null, getViewerAccountId: async () => null });
    await expect(Page({ params: params("nobody"), searchParams: Promise.resolve({}) })).rejects.toThrow("not found");
  });
});
