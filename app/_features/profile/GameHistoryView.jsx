import React from "react";
import { PageFrame, PageHeader } from "../../ui/PageFrame.jsx";
import { PageState } from "../../ui/PageState.jsx";
import { RouteFilterSection } from "../../ui/RouteFilterSection";
import { GameHistoryList } from "./GameHistoryList";
import { ProfileLinkButton } from "./ProfileParts";
import { formatGameCount, historyHref, profileHref } from "./profileFormat";

const FILTERS = [
  { value: "all", label: "All" },
  { value: "people", label: "People" },
  { value: "bots", label: "Bots" },
];

const EMPTY_FILTER_COPY = {
  people: "No finished games against people yet",
  bots: "No finished games against bots yet",
};

export function GameHistoryView({ history, isOwnProfile = false, accountControl = null, now = new Date() }) {
  const { account, summary, opponents } = history;
  const username = account.currentUsername;
  const hasGames = summary.totalGames > 0;

  return (
    <PageFrame currentPath={historyHref(username)} account={accountControl}>
      <PageHeader
        back={{ href: profileHref(username), label: isOwnProfile ? "Your profile" : username }}
        title={isOwnProfile ? "Your games" : `${username}’s games`}
        description={`${formatGameCount(summary.totalGames)} · ${summary.wins} win${summary.wins === 1 ? "" : "s"}. Newest first; open one to watch its replay.`}
      />

      <RouteFilterSection
        title="Finished games" label="Opponents" density="compact" value={opponents}
        options={hasGames ? FILTERS.map(option => ({ ...option, href: historyHref(username, { opponents: option.value }) })) : []}
      >
        {history.games.length === 0 ? (
          <PageState
            title={hasGames ? EMPTY_FILTER_COPY[opponents] : "No finished games yet"}
            body={!hasGames && isOwnProfile ? "Your finished games and their replays will appear here." : null}
            actions={!hasGames && isOwnProfile ? <ProfileLinkButton href="/" variant="primary">Play a game</ProfileLinkButton> : null}
          />
        ) : (
          // A new filter is a new list: the key resets games loaded in place.
          <GameHistoryList
            key={opponents}
            username={username}
            opponents={opponents}
            initialGames={history.games}
            total={history.total}
            initialCursor={history.hasMore ? history.nextCursor : null}
            now={now.toISOString()}
          />
        )}
      </RouteFilterSection>
    </PageFrame>
  );
}
