import React from "react";
import { PageFrame, PageHeader, PageSection } from "../../ui/PageFrame.jsx";
import { PageState } from "../../ui/PageState.jsx";
import { ProfileGameColumns, ProfileGameList } from "./ProfileGameList";
import { PROFILE_SITE_NAV, ProfileAvatar, ProfileLinkButton } from "./ProfileParts";
import { ProfileStats } from "./ProfileStats";
import { formatGameCount, formatJoined, historyHref, profileHref } from "./profileFormat";

// The same page for everyone: the owner sees the same data, plus an account
// link and a Play prompt when there is nothing to show yet.
//
// `ratingSlot` is reserved for the rating/leaderboards work. Nothing renders
// there until that work passes a node in; no rating is derived here.
export function PublicProfileView({ profile, isOwnProfile = false, ratingSlot = null, now = new Date() }) {
  const { account, summary, recentForm = [], recentGames = [] } = profile;
  const username = account.currentUsername;
  const headerActions =
    isOwnProfile || ratingSlot ? (
      <>
        {ratingSlot}
        {isOwnProfile ? <ProfileLinkButton href="/account">Account settings</ProfileLinkButton> : null}
      </>
    ) : null;

  return (
    <PageFrame nav={PROFILE_SITE_NAV} currentPath={profileHref(username)}>
      {/* The identity avatar sits on the table beside the kit's page title. */}
      <div className="flex items-center gap-ui-4 sm:items-end">
        <ProfileAvatar emoji={account.avatarEmoji} color={account.avatarColor} />
        <div className="min-w-0 flex-1">
          <PageHeader
            eyebrow={isOwnProfile ? "Your profile" : "Player"}
            title={username}
            description={formatJoined(account.createdAt)}
            actions={headerActions}
          />
        </div>
      </div>

      <ProfileStats summary={summary} recentForm={recentForm} />

      <PageSection
        title="Recent games"
        flush
        actions={
          summary.totalGames > 0 ? (
            <a href={historyHref(username)} className="settlehex-ui-link settlehex-ui-focus inline-block type-action-small text-ink-link">
              {summary.totalGames > recentGames.length ? `All ${formatGameCount(summary.totalGames)}` : "Game history"}
            </a>
          ) : null
        }
      >
        {recentGames.length === 0 ? (
          <PageState
            title="No finished games yet"
            body={isOwnProfile ? "Your finished games and their replays will appear here." : null}
            actions={isOwnProfile ? <ProfileLinkButton href="/" variant="primary">Play a game</ProfileLinkButton> : null}
          />
        ) : (
          <div className="flex flex-col gap-ui-2">
            <ProfileGameColumns />
            <ProfileGameList games={recentGames} now={now} label="Recent games" />
            <p className="px-ui-3 pb-ui-1 pt-ui-2 type-caption text-ink-secondary">
              Each game opens its replay; a name opens that player’s profile. Scores show {isOwnProfile ? "your" : `${username}’s`} points first.
            </p>
          </div>
        )}
      </PageSection>
    </PageFrame>
  );
}
