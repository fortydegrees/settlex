import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { leaderboardFixture } from "../../dev/leaderboard/fixtures.js";
import { leaderboardLinks, readLeaderboardQuery } from "./leaderboardNavigation.js";
import { RatingTrend } from "./RatingTrend.jsx";

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("../../ui/SegmentedControl", () => ({ SegmentedControl: () => null }));
vi.mock("../../ui/Button", () => ({ Button: () => null }));
vi.mock("../../ui/DisplayText", () => ({ BrandWordmark: () => <span>SettleHex</span> }));
vi.mock("./LeaderboardControls", () => ({
  LeaderboardLoadMore: ({ href }) => <a href={href}>Load more</a>,
}));
import { LeaderboardView } from "./LeaderboardView.jsx";

function renderLeaderboard(preset, searchParams = {}) {
  const query = readLeaderboardQuery(searchParams);
  const leaderboard = leaderboardFixture(preset, query);
  const links = leaderboardLinks("/dev/leaderboard", query, preset);
  return renderToStaticMarkup(<LeaderboardView leaderboard={leaderboard} links={links} />);
}

describe("leaderboard", () => {
  it("pins the viewer before the loaded list and drops the pin once their row is loaded", () => {
    const firstPage = renderLeaderboard("populated");
    expect(firstPage).toContain("Your place");
    expect(firstPage).toContain("Top 10");
    expect(firstPage).toContain("limit=20");
    expect(firstPage.match(/aria-current="true"/g)).toHaveLength(1);

    const more = renderLeaderboard("populated", { limit: "20" });
    expect(more).not.toContain("Your place");
    expect(more.match(/aria-current="true"/g)).toHaveLength(1);
    expect(more.match(/href="\/u\/MerryWheatXC"/g)).toHaveLength(1);
  });

  it("recognises the viewer in Around me without pinning the row", () => {
    const html = renderLeaderboard("populated", { view: "around" });
    expect(html).toContain("Around you");
    expect(html).not.toContain("Your place");
    expect(html.match(/aria-current="true"/g)).toHaveLength(1);
  });

  it("explains fresh rankings and links guests to sign-up", () => {
    const html = renderLeaderboard("guest");
    expect(html).toContain("No settled ratings yet");
    expect(html).toContain('href="/?playOnline=1"');
    expect(html).toContain("2 of about 9 rated games");
    expect(html).toContain("1500, provisional");
    expect(html).toMatch(/<a[^>]*href="\/account"[^>]*>Sign up<\/a>/);
    expect(html).not.toContain('aria-current="true"');
  });

  it("shows provisional players as a separate, unranked group in a sparse board", () => {
    const html = renderLeaderboard("sparse");
    expect(html).toContain('aria-label="Settled players"');
    expect(html).toContain('aria-label="Settling in"');
    expect(html).toContain("6 of about 9 rated games");
    expect(html.indexOf("Your rating is settling")).toBeLessThan(html.indexOf("Settled players"));
    expect(html.match(/aria-current="true"/g)).toHaveLength(1);
  });

  it("keeps an inactive viewer's rating visible without listing them in the rankings", () => {
    const html = renderLeaderboard("inactive", { limit: "20" });
    expect(html).toContain("Your rating");
    expect(html).toContain("Play a rated game to return");
    expect(html).not.toContain('href="/u/MerryWheatXC"');
  });
});

describe("30-day trend", () => {
  const points = [
    { at: "2026-11-04", rating: 1500 },
    { at: "2026-11-04", rating: 1470 },
    { at: "2026-12-04", rating: 1510 },
  ];

  it.each([
    [10, "+10", "text-ink-positive"],
    [-30, "−30", "text-ink-danger"],
    [0, "0", "text-ink-secondary"],
  ])("shows the sign and uses the matching sparkline colour for %s", (change, label, ink) => {
    const html = renderToStaticMarkup(<RatingTrend trend={{ points, change }} />);
    expect(html).toContain('width="56" height="20"');
    expect(html).toContain(`>${label}</span>`);
    expect(html).toContain(ink);
    expect(html).toContain("M2.00 6.00 L28.00 18.00 L54.00 2.00");
  });

  it("distinguishes no history from an unchanged rating", () => {
    const noHistory = renderToStaticMarkup(<RatingTrend />);
    expect(noHistory).not.toContain("<svg");
    expect(noHistory).toContain("No rating history");
  });
});
