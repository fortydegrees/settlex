import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// Button and DisplayText are .js files with JSX, which node-run tests cannot
// parse; stand-ins keep the kit's own markup under test. The Button stand-in
// follows the real pending contract: disabled while pending, unless
// `pendingFocusable` asks for an inert but focusable button instead.
vi.mock("./Button", () => ({
  Button: React.forwardRef(function Button({ children, pending, pendingLabel, pendingFocusable, variant, size, ...props }, ref) {
    const inert = Boolean(pending && pendingFocusable);
    return React.createElement(
      "button",
      {
        ...props,
        ref,
        disabled: pending && !inert ? true : undefined,
        "aria-disabled": inert ? "true" : undefined,
        "data-pending": pending ? "true" : undefined,
      },
      pending ? pendingLabel : children
    );
  }),
}));
vi.mock("./DisplayText", () => ({ BrandWordmark: () => React.createElement("span", null, "SettleHex") }));
import { DataList, LoadMore } from "./DataList.jsx";
import { PageFrame, PageHeader, PageSection } from "./PageFrame.jsx";
import { PageState } from "./PageState.jsx";
import { getStatusSlot, registerStatusSlot, subscribeStatusSlot } from "./StatusSlot.jsx";

const h = React.createElement;
const render = (element) => renderToStaticMarkup(element);
const columns = [
  { key: "name", header: "Player" },
  { key: "rating", header: "Rating", numeric: true },
  { key: "mode", header: "Mode", phone: "meta" },
];
const rows = [
  { id: "a", name: "Ada", rating: 1500, mode: "Rated" },
  { id: "b", name: "Bo", rating: 1400, mode: "Casual" },
];
const count = (html, pattern) => (html.match(pattern) ?? []).length;

describe("DataList", () => {
  it("renders an accessible table with one header row and one row per record", () => {
    const html = render(h(DataList, { label: "Players", columns, rows }));
    expect(html).toContain('role="table"');
    expect(html).toContain('aria-label="Players"');
    expect(count(html, /role="columnheader"/g)).toBe(3);
    expect(count(html, /role="row"/g)).toBe(3);
    expect(html).not.toContain("<a ");
  });

  it("makes each row a real link to its href", () => {
    const html = render(h(DataList, { label: "Players", columns, rows, rowHref: (row) => `/u/${row.id}` }));
    expect(html).toContain('href="/u/a"');
    expect(html).toContain('href="/u/b"');
    expect(count(html, /data-interactive="true"/g)).toBe(2);
  });

  it("uses a button target when rows activate instead of navigating", () => {
    const html = render(h(DataList, { label: "Players", columns, rows, onRowActivate: () => {} }));
    expect(count(html, /<button type="button"/g)).toBe(2);
  });

  it("marks the current row for assistive tech", () => {
    const html = render(h(DataList, { label: "Players", columns, rows, currentKey: "b" }));
    expect(count(html, /aria-current="true"/g)).toBe(1);
  });

  it("repeats phone-meta values under the primary cell", () => {
    const html = render(h(DataList, { label: "Players", columns, rows }));
    expect(count(html, />Rated</g)).toBe(2);
  });

  it("shows busy skeleton rows instead of records while loading", () => {
    const html = render(h(DataList, { label: "Players", columns, rows, loading: true, skeletonRows: 4 }));
    expect(html).toContain('aria-busy="true"');
    expect(html).not.toContain("Ada");
    expect(count(html, /data-skeleton="true"/g)).toBe(4);
    expect(html).toContain("Loading…");
  });

  it("with rowLabel, puts a labelled row link beside primary content that has links of its own", () => {
    const linkedColumns = [
      { key: "name", header: "Opponent", render: (row) => h("a", { href: `/u/${row.name}` }, row.name) },
      ...columns.slice(1),
    ];
    const html = render(
      h(DataList, {
        label: "Games",
        columns: linkedColumns,
        rows,
        rowHref: (row) => `/g/${row.id}`,
        rowLabel: (row) => `Replay of your game against ${row.name}`,
      })
    );
    // The row link is empty and named by rowLabel; the name link is not nested in it.
    expect(html).toMatch(/<a aria-label="Replay of your game against Ada"[^>]*href="\/g\/a"[^>]*><\/a>/);
    expect(html).toContain('<a href="/u/Ada">Ada</a>');
    expect(html).not.toMatch(/<a[^>]*href="\/g\/a"[^>]*>[^<]*<a/);
  });

  it("puts a primary column's lead before a stack of its content and the phone caption", () => {
    const withLead = [{ ...columns[0], lead: (row) => h("i", { "data-avatar": row.id }) }, ...columns.slice(1)];
    const html = render(h(DataList, { label: "Players", columns: withLead, rows }));
    // The caption (mode) shares a stack with the name, beside the avatar, not under it.
    expect(html).toMatch(/<i data-avatar="a"><\/i><span class="[^"]*flex-col[^"]*">Ada<span class="settlehex-ui-data-meta/);
  });

  it("tags only the current row and keeps metadata after its name and tag", () => {
    const html = render(h(DataList, { label: "Players", columns, rows, currentKey: "b", currentTag: "You" }));
    expect(count(html, /settlehex-ui-data-current-tag/g)).toBe(1);
    expect(html).toMatch(/Bo<\/span><span class="settlehex-ui-data-current-tag[^>]*>You<\/span><\/span><span class="settlehex-ui-data-meta/);
  });

  it("groups runs of rows under heading rows without repeating the column header", () => {
    const grouped = [
      { id: "a", name: "Ada", rating: 1500, mode: "Rated", month: "December 2026" },
      { id: "b", name: "Bo", rating: 1400, mode: "Casual", month: "December 2026" },
      { id: "c", name: "Cy", rating: 1300, mode: "Casual", month: "November 2026" },
    ];
    const html = render(
      h(DataList, {
        label: "Games",
        columns,
        rows: grouped,
        groupBy: (row) => row.month,
        groupLabel: (month, monthRows) => `${month} · ${monthRows.length}`,
      })
    );
    expect(count(html, /role="columnheader"/g)).toBe(3);
    expect(count(html, /class="settlehex-ui-data-group"/g)).toBe(2);
    expect(html).toContain("December 2026 · 2");
    expect(html).toContain("November 2026 · 1");
    expect(count(html, /aria-colspan="3"/g)).toBe(2);
    expect(html.indexOf("November 2026")).toBeGreaterThan(html.indexOf("Bo"));
  });

  it("renders the caller's empty state when there are no rows", () => {
    const html = render(h(DataList, { label: "Players", columns, rows: [], empty: h("p", null, "Nobody yet") }));
    expect(html).toBe("<p>Nobody yet</p>");
  });
});

describe("LoadMore", () => {
  it("adds a hidden auto-load marker only when more can load and autoLoad is on", () => {
    const onLoadMore = () => {};
    const withAuto = render(h(LoadMore, { shown: 20, total: 50, onLoadMore, autoLoad: true }));
    expect(count(withAuto, /aria-hidden="true" class="block h-px w-full"/g)).toBe(1);
    expect(render(h(LoadMore, { shown: 20, total: 50, onLoadMore }))).not.toContain("h-px");
    expect(render(h(LoadMore, { shown: 50, total: 50, onLoadMore, autoLoad: true }))).not.toContain("h-px");
  });

  it("offers more while rows remain and keeps its label while pending", () => {
    const html = render(h(LoadMore, { shown: 20, total: 50, pending: true, onLoadMore: () => {} }));
    expect(html).toContain("Showing 20 of 50");
    expect(html).toContain('data-pending="true"');
  });

  it("keeps the waiting button focusable, so an auto-load cannot drop keyboard focus", () => {
    const html = render(h(LoadMore, { shown: 20, total: 50, pending: true, onLoadMore: () => {}, autoLoad: true }));
    const button = html.match(/<button[^>]*>/)?.[0] ?? "";
    expect(button).toContain('aria-disabled="true"');
    expect(button).not.toMatch(/\sdisabled=/);
  });

  it("keeps the progress copy focusable for when the last page removes the button", () => {
    const html = render(h(LoadMore, { shown: 50, total: 50 }));
    expect(html).toMatch(/<p[^>]*tabindex="-1"[^>]*>Showing all 50 results/);
  });

  it("turns into a retry with the error beside it", () => {
    const html = render(h(LoadMore, { shown: 20, total: 50, error: "Couldn't load more games.", onLoadMore: () => {} }));
    expect(html).toContain('role="alert"');
    expect(html).toContain("Try again");
  });

  it("drops the button once everything is shown", () => {
    const html = render(h(LoadMore, { shown: 50, total: 50 }));
    expect(html).toContain("Showing all 50 results");
    expect(html).not.toContain("<button");
  });
});

describe("PageState", () => {
  it("announces errors and offers retry when the caller can retry", () => {
    const html = render(h(PageState, { variant: "error", onRetry: () => {} }));
    expect(html).toContain('role="alert"');
    expect(html).toContain("Try again");
    expect(render(h(PageState, { variant: "error" }))).not.toContain("<button");
  });

  it("offers sign in for signed-out pages and lets callers replace actions", () => {
    expect(render(h(PageState, { variant: "signedOut", onSignIn: () => {} }))).toContain("Sign in");
    const custom = render(h(PageState, { variant: "signedOut", onSignIn: () => {}, actions: h("a", { href: "/account" }, "Create account") }));
    expect(custom).toContain("Create account");
    expect(custom).not.toContain("<button");
  });

  it("titles itself as a section heading by default, at the caller's level when asked", () => {
    expect(render(h(PageState, {}))).toMatch(/<h3[^>]*>Nothing here yet<\/h3>/);
    expect(render(h(PageState, { headingLevel: 2 }))).toMatch(/<h2[^>]*>Nothing here yet<\/h2>/);
    expect(render(h(PageState, { variant: "notFound", headingLevel: 1 }))).toMatch(/<h1[^>]*>We couldn&#x27;t find that page<\/h1>/);
  });

  it("uses the caller's copy over the preset", () => {
    const html = render(h(PageState, { title: "No lobbies", body: null }));
    expect(html).toContain("No lobbies");
    expect(html).not.toMatch(/<p[ >]/);
  });
});

describe("PageFrame", () => {
  const nav = [
    { label: "Play", href: "/" },
    { label: "Lobbies", href: "/lobbies" },
  ];

  it("marks the current section in both navs and links the brand home", () => {
    const html = render(h(PageFrame, { nav, currentPath: "/lobbies/123" }, h("p", null, "Body")));
    expect(count(html, /aria-current="page"/g)).toBe(2);
    expect(html).toContain('aria-label="SettleHex home"');
    expect(html).toContain('id="page-content"');
    expect(html).toContain("Skip to content");
  });

  it("renders the account slot and page content", () => {
    const html = render(h(PageFrame, { nav, account: h("button", null, "Account") }, h(PageHeader, { title: "Leaderboard" })));
    expect(html).toContain(">Account<");
    expect(html).toMatch(/<h1[^>]*>Leaderboard<\/h1>/);
  });

  it("offers a status slot between the header and the page content", () => {
    const html = render(h(PageFrame, { nav }, h("p", null, "Body")));
    const header = html.indexOf("</header>");
    const slot = html.indexOf("data-settlehex-status-slot");
    expect(header).toBeGreaterThan(-1);
    expect(slot).toBeGreaterThan(header);
    expect(slot).toBeLessThan(html.indexOf('id="page-content"'));
  });

  it("labels sections by their heading", () => {
    const html = render(h(PageSection, { title: "Top players" }, "rows"));
    const id = html.match(/aria-labelledby="([^"]+)"/)?.[1];
    expect(id).toBeTruthy();
    expect(html).toContain(`id="${id}"`);
  });
});

describe("status slot registry", () => {
  it("follows the page that is on screen across a client navigation", () => {
    const seen = [];
    const unsubscribe = subscribeStatusSlot(() => seen.push(getStatusSlot()));
    const oldPage = { page: "old" };
    const newPage = { page: "new" };

    const leaveOld = registerStatusSlot(oldPage);
    expect(getStatusSlot()).toBe(oldPage);
    // The new page may register before the old one finishes unmounting.
    const leaveNew = registerStatusSlot(newPage);
    leaveOld();
    expect(getStatusSlot()).toBe(newPage);
    // A page without PageFrame: banners fall back to their overlay.
    leaveNew();
    expect(getStatusSlot()).toBeNull();
    expect(seen).toEqual([oldPage, newPage, null]);
    unsubscribe();
  });
});
