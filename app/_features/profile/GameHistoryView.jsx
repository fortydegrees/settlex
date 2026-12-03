import React from "react";
import { GameHistoryFilter } from "./GameHistoryFilter";
import { ProfileGameColumns, ProfileGameList } from "./ProfileGameList";
import { ProfileAvatar, ProfileLinkButton, ProfilePageFrame } from "./ProfileParts";
import { formatGameCount, groupGamesByMonth, historyHref, profileHref } from "./profileFormat";

const EMPTY_FILTER_COPY = {
  people: "No finished games against people yet",
  bots: "No finished games against bots yet",
};

function EmptyHistory({ history, isOwnProfile }) {
  const username = history.account.currentUsername;
  const pastTheEnd = history.total > 0;
  const title = pastTheEnd
    ? "No games on this page"
    : history.summary.totalGames > 0
    ? EMPTY_FILTER_COPY[history.opponents]
    : "No finished games yet";

  return (
    <div className="settlehex-ui-inset flex flex-col items-center gap-ui-3 px-ui-5 py-ui-8 text-center">
      <p className="type-section text-ink-primary">{title}</p>
      {pastTheEnd ? (
        <ProfileLinkButton href={historyHref(username, { opponents: history.opponents })}>Newest games</ProfileLinkButton>
      ) : history.summary.totalGames === 0 && isOwnProfile ? (
        <ProfileLinkButton href="/" variant="primary">Play a game</ProfileLinkButton>
      ) : null}
    </div>
  );
}

function Pagination({ history }) {
  const { page, pageCount, pageSize, total, opponents, games } = history;
  if (total <= pageSize || games.length === 0) return null;
  const username = history.account.currentUsername;
  const first = (page - 1) * pageSize + 1;
  const last = first + games.length - 1;

  return (
    <nav aria-label="Game history pages" className="flex flex-col-reverse items-stretch gap-ui-2 px-ui-2 pt-ui-4 sm:flex-row sm:items-center sm:justify-between sm:px-ui-3">
      <p className="text-center type-body-small text-ink-secondary sm:text-left">
        Games {first}–{last} of {total}
      </p>
      <div className="flex gap-ui-2">
        {page > 1 ? (
          <ProfileLinkButton className="flex-1 sm:flex-none" href={historyHref(username, { opponents, page: page - 1 })}>Newer games</ProfileLinkButton>
        ) : null}
        {page < pageCount ? (
          <ProfileLinkButton className="flex-1 sm:flex-none" href={historyHref(username, { opponents, page: page + 1 })}>Older games</ProfileLinkButton>
        ) : null}
      </div>
    </nav>
  );
}

export function GameHistoryView({ history, isOwnProfile = false, now = new Date() }) {
  const { account, summary } = history;
  const groups = groupGamesByMonth(history.games);

  return (
    <ProfilePageFrame>
      <section className="settlehex-ui-pane flex flex-col gap-ui-4 p-ui-4 sm:flex-row sm:items-end sm:justify-between sm:p-ui-6">
        <div className="flex min-w-0 items-center gap-ui-3 sm:gap-ui-4">
          <ProfileAvatar size="header" emoji={account.avatarEmoji} color={account.avatarColor} />
          <div className="min-w-0 space-y-ui-0.5">
            <a href={profileHref(account.currentUsername)} className="settlehex-ui-link settlehex-ui-focus inline-block break-all type-label text-ink-link">
              {isOwnProfile ? "Your profile" : account.currentUsername}
            </a>
            <h1 className="type-title text-ink-primary">Game history</h1>
            <p className="type-label text-ink-secondary">
              {formatGameCount(summary.totalGames)} · {summary.wins} win{summary.wins === 1 ? "" : "s"}
            </p>
          </div>
        </div>
        {summary.totalGames > 0 ? (
          <div className="w-full sm:w-72">
            <GameHistoryFilter username={account.currentUsername} value={history.opponents} />
          </div>
        ) : null}
      </section>

      <section aria-label="Finished games" className="settlehex-ui-pane p-ui-2 sm:p-ui-6">
        {history.games.length === 0 ? (
          <EmptyHistory history={history} isOwnProfile={isOwnProfile} />
        ) : (
          <div className="flex flex-col gap-ui-2">
            <ProfileGameColumns />
            {groups.map((group) => (
              <section key={group.label} aria-label={group.label} className="flex flex-col gap-ui-1">
                <h2 className="settlehex-ui-label px-ui-2 pt-ui-3 sm:px-ui-3">{group.label}</h2>
                <ProfileGameList games={group.games} now={now} />
              </section>
            ))}
          </div>
        )}
        <Pagination history={history} />
      </section>
    </ProfilePageFrame>
  );
}
