import React from "react";
import Link from "next/link";
import { DataList } from "../../ui/DataList.jsx";
import {
  endingLabel,
  formatDuration,
  formatGameDate,
  formatMonthGroup,
  formatScore,
  formatTurns,
  profileHref,
  replayHref,
  replayLabel,
  resultLabel,
} from "./profileFormat";
import { ProfileAvatar, ResultChip } from "./ProfileParts";

const NAME_CLASS = "min-w-0 truncate type-action-small text-ink-primary";

// A person with a public profile is a link; the kit lifts it above the row's
// replay link. Bots, guests and removed accounts are plain names. The avatar
// is the column's `lead`, so the phone caption lines up under the name.
function OpponentName({ opponent }) {
  const name = opponent?.name ?? "Unknown opponent";
  return (
    <span className="flex min-w-0 items-center gap-ui-2">
      {opponent?.username ? (
        <Link href={profileHref(opponent.username)} className={`settlehex-ui-link settlehex-ui-focus max-w-full rounded-small ${NAME_CLASS}`}>
          {name}
        </Link>
      ) : (
        <span className={NAME_CLASS}>{name}</span>
      )}
      {opponent?.kind === "bot" ? (
        <span className="shrink-0 rounded-pill bg-surface-inset px-ui-2 type-caption text-ink-secondary">Bot</span>
      ) : null}
    </span>
  );
}

// "31 turns · 34 min · Resignation"; a part the archive lacks is left out.
// A forfeit before the start reads "Before the start · Disconnect".
const gameLength = (game) =>
  [formatTurns(game.turns, game.started !== false), formatDuration(game.durationMs), endingLabel(game.ending)].filter(Boolean).join(" · ") || null;

const gameColumns = (now) => [
  {
    key: "opponent",
    header: "Opponent",
    primary: true,
    lead: (game) => <ProfileAvatar size="row" emoji={game.opponent?.avatarEmoji} color={game.opponent?.avatarColor} />,
    render: (game) => <OpponentName opponent={game.opponent} />,
  },
  {
    key: "result",
    header: "Result",
    width: "4.5rem",
    phoneWidth: "auto",
    render: (game) => <ResultChip result={game.result}>{resultLabel(game.result)}</ResultChip>,
  },
  {
    key: "score",
    header: "Score",
    width: "4rem",
    phoneWidth: "auto",
    numeric: true,
    render: (game) => <span className="type-action-small text-ink-primary">{formatScore(game.score)}</span>,
  },
  {
    key: "rating", header: "Rating", width: "4.75rem", phone: "meta", align: "end",
    render: game => {
      const change = game.ratingChange;
      if (change == null) return game.aborted ? "Aborted" : "Unrated";
      return <span className={change > 0 ? "text-ink-positive" : change < 0 ? "text-ink-danger" : "text-ink-secondary"}>
        {change > 0 ? "+" : change < 0 ? "−" : ""}{Math.abs(change)}
      </span>;
    },
  },
  { key: "length", header: "Length", width: "14rem", phone: "meta", render: gameLength },
  { key: "date", header: "Date", width: "5rem", align: "end", phone: "meta", render: (game) => formatGameDate(game.finishedAt, now) },
];

// Finished games as kit list rows: the row opens the replay, the opponent's
// name opens their profile. `groupByMonth` adds month headings (history).
export function ProfileGameList({ games, now, label, groupByMonth = false }) {
  return (
    <DataList
      label={label}
      columns={gameColumns(now)}
      rows={games}
      rowKey={(game) => game.archivedMatchId}
      rowHref={replayHref}
      rowLabel={(game) => replayLabel(game, now)}
      groupBy={groupByMonth ? (game) => formatMonthGroup(game.finishedAt) : undefined}
    />
  );
}
