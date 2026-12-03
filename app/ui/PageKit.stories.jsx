import React from "react";
import { expect, within } from "@storybook/test";
import { DataList, LoadMore } from "./DataList";
import { PageFrame, PageHeader, PageSection } from "./PageFrame";
import { PageState, Skeleton } from "./PageState";
import {
  HistorySample,
  LeaderboardSample,
  LobbiesSample,
  SampleAccount,
  samplePageNav,
} from "../_features/dev/page-kit/PageKitSamples";

const meta = {
  title: "Product Patterns/Page Kit",
  parameters: { layout: "fullscreen" },
};
export default meta;

const BASE = "/dev/page-kit";

function Frame({ page, signedIn = true, children }) {
  return (
    <PageFrame currentPath={`${BASE}/${page}`} nav={samplePageNav(BASE)} account={<SampleAccount signedIn={signedIn} />}>
      {children}
    </PageFrame>
  );
}

const phone = { viewport: { defaultViewport: "settlehexMobile" } };
const desktop = { viewport: { defaultViewport: "settlehexDesktop" } };

export const HistoryPage = {
  parameters: desktop,
  render: () => (
    <Frame page="history">
      <HistorySample />
    </Frame>
  ),
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement);
    const table = screen.getByRole("table", { name: "Finished games" });
    const links = within(table).getAllByRole("link");
    expect(links[0]).toHaveAttribute("href", "/g/m-1000");
    // Your games is a personal page: reached from the account menu, not the site nav.
    expect(screen.queryAllByRole("link", { name: "History" })).toHaveLength(0);
  },
};

export const HistoryPhone = { ...HistoryPage, parameters: phone, play: undefined };

export const HistoryLoading = {
  parameters: desktop,
  render: () => (
    <Frame page="history">
      <HistorySample state="loading" />
    </Frame>
  ),
  play: async ({ canvasElement }) => {
    expect(within(canvasElement).getByRole("table")).toHaveAttribute("aria-busy", "true");
  },
};

export const HistoryEmpty = {
  parameters: desktop,
  render: () => (
    <Frame page="history">
      <HistorySample state="empty" />
    </Frame>
  ),
};

export const HistoryError = {
  parameters: desktop,
  render: () => (
    <Frame page="history">
      <HistorySample state="error" />
    </Frame>
  ),
  play: async ({ canvasElement }) => {
    const alert = within(canvasElement).getByRole("alert");
    expect(within(alert).getByRole("button", { name: "Try again" })).toBeEnabled();
  },
};

export const HistorySignedOut = {
  parameters: phone,
  render: () => (
    <Frame page="history" signedIn={false}>
      <HistorySample state="signedOut" />
    </Frame>
  ),
};

export const LoadMorePending = {
  parameters: desktop,
  render: () => (
    <Frame page="history">
      <HistorySample loadMorePending />
    </Frame>
  ),
};

export const LoadMoreFailed = {
  parameters: desktop,
  render: () => (
    <Frame page="history">
      <HistorySample loadMoreError="Couldn't load more games." />
    </Frame>
  ),
};

export const LeaderboardWithCurrentPlayer = {
  parameters: desktop,
  render: () => (
    <Frame page="leaderboard">
      <LeaderboardSample />
    </Frame>
  ),
  play: async ({ canvasElement }) => {
    const rows = within(canvasElement).getAllByRole("row");
    expect(rows.filter((row) => row.getAttribute("aria-current") === "true")).toHaveLength(1);
  },
};

export const LeaderboardPhone = { ...LeaderboardWithCurrentPlayer, parameters: phone, play: undefined };

export const LobbiesWithRowActions = {
  parameters: desktop,
  render: () => (
    <Frame page="lobbies">
      <LobbiesSample />
    </Frame>
  ),
};

export const LobbiesPhone = { ...LobbiesWithRowActions, parameters: phone };

export const LobbiesLoading = {
  parameters: desktop,
  render: () => (
    <Frame page="lobbies">
      <LobbiesSample state="loading" />
    </Frame>
  ),
};

// The parts alone, for adopting pages that compose their own layouts.
export const Parts = {
  parameters: desktop,
  render: () => (
    <Frame page="history">
      <PageHeader back={{ href: BASE, label: "All games" }} eyebrow="Eyebrow" title="Page title" description="One line on what this page is for." />
      <PageSection title="Section with a list" description="DataList, LoadMore complete" flush>
        <DataList
          label="Sample"
          columns={[
            { key: "name", header: "Name" },
            { key: "count", header: "Count", numeric: true },
          ]}
          rows={[
            { id: 1, name: "Static row", count: 3 },
            { id: 2, name: "Another static row", count: 12 },
          ]}
        />
        <LoadMore shown={2} total={2} />
      </PageSection>
      <PageSection title="Skeleton for custom layouts">
        <div className="flex items-center gap-ui-4">
          <Skeleton className="h-16 w-16" />
          <div className="grid flex-1 gap-ui-2">
            <Skeleton className="h-ui-4 w-1/3" />
            <Skeleton className="h-ui-3 w-1/2" />
          </div>
        </div>
      </PageSection>
      <div className="grid gap-ui-6 md:grid-cols-3">
        <PageSection>
          <PageState headingLevel={2} />
        </PageSection>
        <PageSection>
          <PageState headingLevel={2} variant="error" onRetry={() => {}} />
        </PageSection>
        <PageSection>
          <PageState headingLevel={2} variant="signedOut" onSignIn={() => {}} />
        </PageSection>
      </div>
    </Frame>
  ),
};
