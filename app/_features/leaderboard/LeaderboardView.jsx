import React from "react";
import Link from "next/link";
import { DataList } from "../../ui/DataList";
import { PageFrame, PageHeader, PageSection } from "../../ui/PageFrame";
import { PageState } from "../../ui/PageState";
import { PlayerAvatarEmoji } from "../account/PlayerAvatarEmoji";
import { getPlayerColorOption } from "../theme/playerColors";
import { RouteFilterSection } from "../../ui/RouteFilterSection";
import { LeaderboardLoadMore } from "./LeaderboardControls";
import { RatingTrend } from "./RatingTrend";

const FIND_GAME_LINK = "/?playOnline=1";
const SETTLING_GAMES = 9;
const countFormat = new Intl.NumberFormat("en-GB");
const countGames = (count) => `${countFormat.format(count)} rated ${count === 1 ? "game" : "games"}`;
const profileHref = ({ username }) => `/u/${encodeURIComponent(username)}`;
const rowKey = (row) => row.accountId;
const settlingProgress = (games) => games < SETTLING_GAMES
  ? `${games} of about ${SETTLING_GAMES} rated games`
  : countGames(games);

function ActionLink({ href, secondary = false, children }) {
  return (
    <Link
      href={href}
      className={`settlehex-ui-button settlehex-ui-focus min-h-[2.75rem] px-ui-4 py-ui-2 type-action-small ${
        secondary ? "settlehex-ui-button-secondary" : "settlehex-ui-button-primary"
      }`}
    >
      {children}
    </Link>
  );
}

function Avatar({ row }) {
  const colour = getPlayerColorOption(row.avatarColor);
  return (
    <span
      aria-hidden="true"
      className={`settlehex-ui-avatar grid h-8 w-8 shrink-0 place-items-center rounded-pill bg-gradient-to-br ${colour.gradient}`}
    >
      <PlayerAvatarEmoji emoji={row.avatarEmoji} />
    </span>
  );
}

function RatingValue({ label }) {
  if (!label.endsWith("?")) return <span className="text-ink-primary">{label}</span>;
  return (
    <span>
      <span className="sr-only">{label.slice(0, -1)}, provisional</span>
      <span aria-hidden="true" className="text-ink-primary">{label.slice(0, -1)}<span className="text-ink-secondary">?</span></span>
    </span>
  );
}

function SettlingMeter({ games, className = "" }) {
  if (games >= SETTLING_GAMES) return null;
  return (
    <meter
      className={`settlehex-ui-rating-meter ${className}`}
      min={0}
      max={SETTLING_GAMES}
      value={games}
      aria-label="Rated games toward a settled rating"
    />
  );
}

const PLAYER_COLUMN = {
  key: "username",
  header: "Player",
  primary: true,
  lead: (row) => <Avatar row={row} />,
  render: (row) => <span className="block truncate type-action-small text-ink-primary">{row.username}</span>,
};

const RANKED_COLUMNS = [
  { key: "rank", header: "#", width: "2.5rem", phoneWidth: "1.5rem", numeric: true },
  PLAYER_COLUMN,
  {
    key: "rating", header: "Rating", width: "5rem", phoneWidth: "3rem", numeric: true,
    render: (row) => <span className="type-action-small text-ink-primary">{Math.round(row.rating)}</span>,
  },
  {
    key: "ratedGames", header: "Rated games", width: "6rem", numeric: true, phone: "meta",
    render: (row) => countFormat.format(row.ratedGames),
    metaRender: (row) => countGames(row.ratedGames),
  },
  {
    key: "trend", header: "Last 30 days", width: "9rem", numeric: true, phone: "meta",
    render: (row) => <RatingTrend trend={row.trend} className="settlehex-ui-leaderboard-trend" />,
    metaRender: (row) => <RatingTrend trend={row.trend} includePeriod />,
  },
];

const SETTLING_COLUMNS = [
  PLAYER_COLUMN,
  {
    key: "label", header: "Rating", width: "5rem", phoneWidth: "3rem", numeric: true,
    render: (row) => <RatingValue label={row.label} />,
  },
  {
    key: "ratedGames", header: "Settling", width: "12rem", align: "end", phone: "meta",
    render: (row) => (
      <span className="inline-flex items-center gap-ui-2 type-caption">
        <SettlingMeter games={row.ratedGames} className="w-[4.5rem]" />
        {settlingProgress(row.ratedGames)}
      </span>
    ),
    metaRender: (row) => settlingProgress(row.ratedGames),
  },
];

function RankedPlayers({ rows, total, viewerRating, yourPlace, view, links }) {
  if (!rows.length) {
    return (
      <PageSection>
        <PageState
          title="No settled ratings yet"
          headingLevel={2}
          body="A rating settles after about nine rated games. The first players to get there open the board."
          actions={<ActionLink href={FIND_GAME_LINK}>Find a rated game</ActionLink>}
        />
      </PageSection>
    );
  }

  const around = view === "around";
  const title = around ? "Around you" : total < 10 ? "Settled players" : "Top players";
  const description = `${countFormat.format(total)} settled ${total === 1 ? "player" : "players"}, active in the last 30 days`;
  // A rank can move onto the loaded page between requests.
  const pinned = yourPlace && !rows.some((row) => row.accountId === yourPlace.accountId) ? yourPlace : null;
  const displayed = pinned ? [pinned, ...rows] : rows;

  return (
    <RouteFilterSection title={title} description={description} label="Leaderboard view" value={view}
      options={viewerRating?.rank && (around || total > 7) ? [
        { value: "top", label: "Top players", href: links.topHref },
        { value: "around", label: "Around me", href: links.aroundHref },
      ] : []}
    >
      <DataList
        label={title}
        columns={RANKED_COLUMNS}
        rows={displayed}
        rowKey={rowKey}
        rowHref={profileHref}
        currentKey={viewerRating?.accountId}
        currentTag="You"
        groupBy={pinned ? (row) => row.accountId === pinned.accountId ? "Your place" : `Top ${rows.length}` : undefined}
      />
      {around ? (
        <p className="px-ui-2 pb-ui-2 pt-ui-3 type-caption text-ink-secondary">
          Showing {rows.length} of {total} players
        </p>
      ) : (
        <LeaderboardLoadMore shown={rows.length} total={total} href={links.moreHref} />
      )}
    </RouteFilterSection>
  );
}

function ClaimRating() {
  return (
    <>
      <p className="type-body-small text-ink-secondary">
        Your guest games count. Sign up to keep your rating and appear on the board once it settles.
      </p>
      <ActionLink href="/account" secondary>Sign up</ActionLink>
    </>
  );
}

function YourRating({ viewerRating, hasRankings }) {
  if (!viewerRating || viewerRating.rank) return null;
  const { claimed, ratedGames, label, provisional, trend } = viewerRating;

  if (hasRankings && provisional) {
    return (
      <PageSection>
        <div className="flex flex-col gap-ui-4 sm:flex-row sm:items-center sm:gap-ui-6">
          <div className="flex min-w-0 flex-1 flex-col gap-ui-3">
            <div className="flex flex-wrap items-baseline gap-ui-3">
              <h2 className="settlehex-ui-heading">Your rating is settling</h2>
              <span className="type-section tabular-nums"><RatingValue label={label} /></span>
            </div>
            <SettlingMeter games={ratedGames} className="w-full" />
            <p className="type-body-small text-ink-secondary">
              {settlingProgress(ratedGames)} played. The “?” means your rating is still provisional,
              so it moves faster after each game.
            </p>
            {!claimed ? <ClaimRating /> : null}
          </div>
          <ActionLink href={FIND_GAME_LINK}>Find a rated game</ActionLink>
        </div>
      </PageSection>
    );
  }

  return (
    <PageSection title="Your rating">
      <div className="flex flex-col gap-ui-3">
        <div className="flex items-baseline justify-between gap-ui-3">
          <span className="type-body-small text-ink-secondary">
            {provisional ? settlingProgress(ratedGames) : countGames(ratedGames)}
          </span>
          <span className="type-section tabular-nums"><RatingValue label={label} /></span>
        </div>
        {provisional ? <SettlingMeter games={ratedGames} className="w-full" /> : null}
        {trend?.change != null ? <RatingTrend trend={trend} className="self-start type-body-small" includePeriod /> : null}
        {claimed ? (
          <p className="type-body-small text-ink-secondary">
            {provisional
              ? "Your rating will appear here once it settles and you have played a rated game in the last 30 days."
              : "Play a rated game to return to the leaderboard."}
          </p>
        ) : <ClaimRating />}
      </div>
    </PageSection>
  );
}

export function LeaderboardView({ leaderboard, links, account }) {
  const { total, viewerRating, settlingRows = [], settlingTotal } = leaderboard;
  const visibleSettlingRows = total ? settlingRows : [];
  const yourRating = <YourRating viewerRating={viewerRating} hasRankings={total > 0} />;

  return (
    <PageFrame currentPath="/leaderboard" account={account}>
      <PageHeader
        title="Leaderboard"
        description="Duel ratings from rated games against people. Updated after every rated game."
      />
      {total > 0 && viewerRating?.provisional ? yourRating : null}
      <RankedPlayers {...leaderboard} links={links} />
      {visibleSettlingRows.length ? (
        <PageSection
          title="Settling in"
          description="Players whose ratings are still provisional."
          flush
        >
          <DataList
            label="Settling in"
            columns={SETTLING_COLUMNS}
            rows={visibleSettlingRows}
            rowKey={rowKey}
            rowHref={profileHref}
            currentKey={viewerRating?.accountId}
            currentTag="You"
          />
          <LeaderboardLoadMore shown={visibleSettlingRows.length} total={settlingTotal} href={links.moreSettlingHref} />
        </PageSection>
      ) : null}
      {!total || !viewerRating?.provisional ? yourRating : null}
      {total ? (
        <PageSection title="How ratings work">
          <p className="type-body-small text-ink-secondary">
            Everyone starts at 1500. Ratings move most in your first games and settle after about nine. The “?”
            marks a provisional rating. Players who have signed up, have a settled rating and have played a rated game in the last 30
            days appear on the leaderboard. Public matchmaking duels count once someone places a settlement.
            Custom games, Play a Friend and bot games are unrated.
          </p>
        </PageSection>
      ) : (
        <p className="settlehex-ui-sky-ink-muted px-ui-1 type-caption">
          Public matchmaking duels count once someone places a settlement. Custom games, Play a Friend and bot games are unrated.
        </p>
      )}
    </PageFrame>
  );
}
