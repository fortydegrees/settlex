import React from "react";
import { ProfileGameColumns, ProfileGameList } from "./ProfileGameList";
import { ProfileAvatar, ProfileLinkButton, ProfilePageFrame } from "./ProfileParts";
import { ProfileStats } from "./ProfileStats";
import { formatGameCount, formatJoined, historyHref } from "./profileFormat";

// The same page for everyone: the owner sees the same data, plus an account
// link and a Play prompt when there is nothing to show yet.
//
// `ratingSlot` is reserved for the rating/leaderboards work. Nothing renders
// there until that work passes a node in; no rating is derived here.
export function PublicProfileView({ profile, isOwnProfile = false, ratingSlot = null, now = new Date() }) {
  const { account, summary, recentForm = [], recentGames = [] } = profile;

  return (
    <ProfilePageFrame>
      <section className="settlehex-ui-pane flex flex-col gap-ui-4 p-ui-5 sm:flex-row sm:items-center sm:justify-between sm:p-ui-6">
        <div className="flex min-w-0 items-center gap-ui-4">
          <ProfileAvatar emoji={account.avatarEmoji} color={account.avatarColor} />
          <div className="min-w-0 space-y-ui-1">
            <p className="settlehex-ui-label">{isOwnProfile ? "Your profile" : "Player"}</p>
            <h1 className="break-words type-title text-ink-primary">{account.currentUsername}</h1>
            <p className="type-label text-ink-secondary">{formatJoined(account.createdAt)}</p>
          </div>
        </div>
        {isOwnProfile || ratingSlot ? (
          <div className="flex flex-wrap items-center gap-ui-3 sm:justify-end">
            {ratingSlot}
            {isOwnProfile ? (
              <a href="/account" className="settlehex-ui-link settlehex-ui-link-underlined settlehex-ui-focus inline-block type-action-small text-ink-link">
                Account settings
              </a>
            ) : null}
          </div>
        ) : null}
      </section>

      <ProfileStats summary={summary} recentForm={recentForm} />

      <section aria-labelledby="recent-games-heading" className="settlehex-ui-pane p-ui-3 sm:p-ui-6">
        <div className="flex items-baseline justify-between gap-ui-4 px-ui-2 pb-ui-2 pt-ui-1 sm:px-0 sm:pt-0">
          <h2 id="recent-games-heading" className="settlehex-ui-heading">Recent games</h2>
          {summary.totalGames > 0 ? (
            <a href={historyHref(account.currentUsername)} className="settlehex-ui-link settlehex-ui-focus inline-block type-action-small text-ink-link">
              {summary.totalGames > recentGames.length ? `All ${formatGameCount(summary.totalGames)}` : "Game history"}
            </a>
          ) : null}
        </div>
        {recentGames.length === 0 ? (
          <div className="settlehex-ui-inset mt-ui-2 flex flex-col items-center gap-ui-3 px-ui-5 py-ui-8 text-center sm:mt-ui-4">
            <p className="type-section text-ink-primary">No finished games yet</p>
            {isOwnProfile ? (
              <>
                <p className="max-w-sm type-body-small text-ink-secondary">Your finished games and their replays will appear here.</p>
                <ProfileLinkButton href="/" variant="primary">Play a game</ProfileLinkButton>
              </>
            ) : null}
          </div>
        ) : (
          <div className="mt-ui-1 flex flex-col gap-ui-2 sm:mt-ui-3">
            <ProfileGameColumns />
            <ProfileGameList games={recentGames} now={now} label="Recent games" />
            <p className="px-ui-3 pt-ui-2 type-caption text-ink-secondary">Each game opens its replay; a name opens that player’s profile. Scores show {isOwnProfile ? "your" : `${account.currentUsername}’s`} points first.</p>
          </div>
        )}
      </section>
    </ProfilePageFrame>
  );
}
