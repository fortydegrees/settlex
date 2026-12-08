"use client";

import React, { useState } from "react";
import Link from "next/link";
import { PlusIcon } from "@heroicons/react/20/solid";
import { Button } from "../../../ui/Button";
import { DataList, LoadMore } from "../../../ui/DataList";
import { PageFrame, PageHeader, PageSection } from "../../../ui/PageFrame";
import { PageState } from "../../../ui/PageState";
import { SegmentedControl } from "../../../ui/SegmentedControl";
import { PlayerAvatarEmoji } from "../../account/PlayerAvatarEmoji";
import { SystemAccountMenu } from "../../home/SystemAccountMenu";
import { getPlayerColorOption } from "../../theme/playerColors";
import { guestIdentity, matchAlertFixtures } from "../storybook/accountFixtures";
import {
  HISTORY_TOTAL,
  LEADERBOARD_ROWS,
  LEADERBOARD_YOU,
  LOBBY_ROWS,
  formatShortDate,
  makeHistoryRows,
} from "./pageKitFixtures";

// Sample pages built only from the page kit, so the kit can be judged as one
// product. Data is fixture-only; `state` forces each page-level state.
export const SAMPLE_STATES = [
  { value: "content", label: "Content" },
  { value: "loading", label: "Loading" },
  { value: "empty", label: "Empty" },
  { value: "error", label: "Error" },
  { value: "signedOut", label: "Signed out" },
];

const noop = () => {};

export function SampleAccount({ signedIn = true }) {
  return (
    <SystemAccountMenu
      identity={guestIdentity}
      accountStatus="claimed"
      hasIdentity={signedIn}
      matchAlertDisplay={matchAlertFixtures.off}
      onOpenAccount={noop}
      onOpenSignIn={noop}
      onOpenSaveProfile={noop}
      onSignOut={noop}
    />
  );
}

// Avatar for a primary column's `lead`, so the phone caption sits under the name.
function PlayerAvatar({ player }) {
  const colour = getPlayerColorOption(player.colourId);
  return (
    <span
      aria-hidden="true"
      className={`settlehex-ui-avatar grid h-8 w-8 shrink-0 place-items-center rounded-pill bg-gradient-to-br ${colour.gradient}`}
    >
      <PlayerAvatarEmoji emoji={player.emoji} />
    </span>
  );
}

function PlayerName({ player, profileLink = false }) {
  const nameClass = "min-w-0 truncate type-action-small text-ink-primary";
  if (profileLink && !player.bot) {
    return (
      <Link
        href={`/u/${encodeURIComponent(player.name)}`}
        className={`settlehex-ui-link settlehex-ui-focus max-w-full self-start rounded-small ${nameClass}`}
      >
        {player.name}
      </Link>
    );
  }
  return <span className={`block ${nameClass}`}>{player.name}</span>;
}

function ResultTag({ result }) {
  const won = result === "win";
  return (
    <span
      className={`inline-flex rounded-pill px-ui-2 py-ui-0.5 type-caption ${
        won ? "bg-surface-positive text-ink-positive" : "bg-surface-inset text-ink-secondary"
      }`}
    >
      {won ? "Won" : "Lost"}
    </span>
  );
}

const HISTORY_COLUMNS = [
  { key: "opponent", header: "Opponent", primary: true, lead: (row) => <PlayerAvatar player={row.opponent} />, render: (row) => <PlayerName player={row.opponent} profileLink /> },
  { key: "result", header: "Result", width: "5rem", render: (row) => <ResultTag result={row.result} /> },
  { key: "score", header: "Score", width: "4.5rem", numeric: true, phone: "show" },
  { key: "mode", header: "Mode", width: "6rem", phone: "meta" },
  { key: "length", header: "Length", width: "5rem", numeric: true, phone: "meta", render: (row) => `${row.minutes} min` },
  // On phones the month heading stands in for the date, so the caption stays one line.
  { key: "date", header: "Played", width: "5.5rem", numeric: true, phone: "hide", render: (row) => formatShortDate(row.finishedAt) },
];

// History groups by month: the row opens the replay, the opponent's name
// opens their profile, so the row link sits beside the cell (rowLabel).
// Month headings carry no count: with Load more a month can span pages.
const monthFormat = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const historyMonth = (row) => monthFormat.format(new Date(row.finishedAt));
const historyRowLabel = (row) =>
  `Replay: ${row.result === "win" ? "won" : "lost"} ${row.score} against ${row.opponent.name}, ${formatShortDate(row.finishedAt)}`;

const PAGE_SIZE = 12;

function useSampleState(state) {
  const [retrying, setRetrying] = useState(false);
  const retry = () => {
    setRetrying(true);
    window.setTimeout(() => setRetrying(false), 1200);
  };
  return { loading: state === "loading", retrying, retry };
}

export function HistorySample({ state = "content", loadMorePending, loadMoreError = "" }) {
  const [filter, setFilter] = useState("all");
  const [shown, setShown] = useState(PAGE_SIZE);
  const [pending, setPending] = useState(false);
  const { loading, retrying, retry } = useSampleState(state);
  const rows = makeHistoryRows(shown).filter((row) => filter === "all" || row.result === filter);
  const loadMore = () => {
    setPending(true);
    window.setTimeout(() => {
      setShown((value) => Math.min(value + PAGE_SIZE, HISTORY_TOTAL));
      setPending(false);
    }, 700);
  };

  let body;
  if (state === "error") {
    body = <PageState variant="error" title="Your games didn't load" onRetry={retry} retrying={retrying} />;
  } else if (state === "signedOut") {
    body = (
      <PageState
        variant="signedOut"
        title="Sign in to see your games"
        body="Every finished game is saved to your account, with its replay."
        onSignIn={noop}
      />
    );
  } else {
    body = (
      <>
        <DataList
          label="Finished games"
          columns={HISTORY_COLUMNS}
          rows={state === "empty" ? [] : rows}
          rowHref={(row) => `/g/${row.id}`}
          rowLabel={historyRowLabel}
          groupBy={historyMonth}
          loading={loading}
          empty={
            <PageState
              title="No finished games yet"
              body="Games you finish appear here with their replays."
              actions={<Button size="sm">Find a game</Button>}
            />
          }
        />
        {state === "content" ? (
          <LoadMore
            shown={shown}
            total={HISTORY_TOTAL}
            pending={loadMorePending ?? pending}
            error={loadMoreError}
            onLoadMore={loadMore}
            autoLoad
          />
        ) : null}
      </>
    );
  }

  return (
    <>
      <PageHeader
        eyebrow="Your games"
        title="Game history"
        description="Finished games, newest first. Open one to watch its replay."
      />
      <PageSection
        flush
        title="Finished games"
        actions={
          state === "content" ? (
            <SegmentedControl
              label="Show"
              density="compact"
              value={filter}
              onValueChange={setFilter}
              options={[
                { value: "all", label: "All" },
                { value: "win", label: "Wins" },
                { value: "loss", label: "Losses" },
              ]}
            />
          ) : null
        }
      >
        {body}
      </PageSection>
    </>
  );
}

const LEADERBOARD_COLUMNS = [
  { key: "rank", header: "#", width: "2.5rem", phoneWidth: "2rem", numeric: true },
  { key: "player", header: "Player", primary: true, lead: (row) => <PlayerAvatar player={row.player} />, render: (row) => <PlayerName player={row.player} /> },
  { key: "rating", header: "Rating", width: "5rem", numeric: true },
  { key: "ratedGames", header: "Rated games", width: "6rem", numeric: true, phone: "meta", metaRender: (row) => `${row.ratedGames} games` },
  { key: "change30", header: "Last 30 days", width: "9rem", numeric: true, phone: "meta", render: (row) => <RatingChange value={row.change30} />, metaRender: (row) => <RatingChange value={row.change30} suffix=" in 30 days" /> },
];

// Rating change with an arrow for sighted readers and words for screen readers.
function RatingChange({ value, suffix = "" }) {
  if (value === 0) return <span>No change</span>;
  const up = value > 0;
  return (
    <span>
      <span aria-hidden="true">{up ? "▲" : "▼"} </span>
      <span className="sr-only">{up ? "Up " : "Down "}</span>
      {Math.abs(value)}
      {suffix}
    </span>
  );
}

export function LeaderboardSample({ state = "content" }) {
  const { loading, retrying, retry } = useSampleState(state);
  return (
    <>
      <PageHeader title="Leaderboard" description="Rated 1v1 games against people. Updated after every rated game." />
      <PageSection flush title="Top players">
        {state === "error" ? (
          <PageState variant="error" title="The leaderboard didn't load" onRetry={retry} retrying={retrying} />
        ) : (
          <DataList
            label="Top players"
            columns={LEADERBOARD_COLUMNS}
            rows={state === "empty" ? [] : LEADERBOARD_ROWS}
            rowHref={(row) => `/u/${encodeURIComponent(row.player.name)}`}
            currentKey={LEADERBOARD_YOU}
            currentTag="You"
            loading={loading}
            empty={<PageState title="No rated games yet" body="Play a rated game to be the first on the board." />}
          />
        )}
      </PageSection>
    </>
  );
}

const LOBBY_COLUMNS = [
  { key: "host", header: "Host", primary: true, lead: (row) => <PlayerAvatar player={row.host} />, render: (row) => <PlayerName player={row.host} /> },
  { key: "mode", header: "Mode", width: "5.5rem", phone: "meta" },
  { key: "rules", header: "Rules", width: "minmax(0, 1.4fr)", phone: "meta" },
  { key: "timer", header: "Timer", width: "6rem", phone: "hide" },
  { key: "waiting", header: "Waiting", width: "5rem", numeric: true, phone: "hide" },
  {
    key: "join",
    header: <span className="sr-only">Action</span>,
    width: "5.5rem",
    align: "end",
    render: () => (
      <Button size="sm" variant="secondary">
        Join
      </Button>
    ),
  },
];

export function LobbiesSample({ state = "content" }) {
  const { loading, retrying, retry } = useSampleState(state);
  return (
    <>
      <PageHeader
        title="Open lobbies"
        description="Join a waiting player, or open a lobby of your own."
        actions={
          <Button variant="primary" size="md">
            <PlusIcon className="h-5 w-5" aria-hidden="true" />
            Open a lobby
          </Button>
        }
      />
      <PageSection flush title="Waiting for an opponent" description={state === "content" ? `${LOBBY_ROWS.length} open` : null}>
        {state === "error" ? (
          <PageState variant="error" title="Lobbies didn't load" onRetry={retry} retrying={retrying} />
        ) : (
          <DataList
            label="Open lobbies"
            columns={LOBBY_COLUMNS}
            rows={state === "empty" ? [] : LOBBY_ROWS}
            loading={loading}
            skeletonRows={3}
            empty={
              <PageState
                title="No open lobbies right now"
                body="Open one and we'll match the next player who arrives."
                actions={<Button size="sm">Open a lobby</Button>}
              />
            }
          />
        )}
      </PageSection>
    </>
  );
}

export const SAMPLE_PAGES = {
  history: { label: "History", Component: HistorySample },
  leaderboard: { label: "Leaderboard", Component: LeaderboardSample },
  lobbies: { label: "Lobbies", Component: LobbiesSample },
};

export function samplePageNav(base = "/dev/page-kit") {
  return [
    { label: "Play", href: "/" },
    { label: "Lobbies", href: `${base}/lobbies` },
    { label: "Leaderboard", href: `${base}/leaderboard` },
  ];
}

export function SamplePage({ page = "history", state = "content", base = "/dev/page-kit", account }) {
  const sample = SAMPLE_PAGES[page] ?? SAMPLE_PAGES.history;
  const { Component } = sample;
  return (
    <PageFrame
      currentPath={`${base}/${page}`}
      nav={samplePageNav(base)}
      account={account ?? <SampleAccount signedIn={state !== "signedOut"} />}
    >
      <Component state={state} />
    </PageFrame>
  );
}
