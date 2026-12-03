import React from "react";
import { ChevronRightIcon } from "@heroicons/react/24/outline";
import {
  endingLabel,
  formatGameDate,
  formatScore,
  formatTurns,
  replayHref,
  resultLabel,
  scoreLabel,
} from "./profileFormat";
import { ProfileAvatar, ResultChip } from "./ProfileParts";

// Phone: avatar | name | result + score, with turns and date underneath.
// Desktop: one aligned row per game under the column header.
const ROW_GRID =
  "grid grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-x-ui-3 gap-y-ui-0.5 md:grid-cols-[6rem_minmax(0,1fr)_5.5rem_8rem_6.5rem_1rem] md:gap-y-0";

function Separator() {
  return <span aria-hidden="true" className="md:hidden">·</span>;
}

export function ProfileGameRow({ game, now }) {
  const turns = formatTurns(game.turns);
  const ending = endingLabel(game.ending);
  const opponent = game.opponent;

  return (
    <li>
      <a href={replayHref(game)} className={`settlehex-ui-selectable-row settlehex-ui-focus ${ROW_GRID}`}>
        <span className="sr-only">Replay: </span>
        <span className="contents md:col-start-2 md:row-start-1 md:flex md:min-w-0 md:items-center md:gap-ui-2.5">
          <ProfileAvatar size="row" emoji={opponent?.avatarEmoji} color={opponent?.avatarColor} className="row-span-2 md:row-span-1" />
          <span className="flex min-w-0 items-center gap-ui-2">
            <span className="sr-only">against </span>
            <span className="truncate type-action-small text-ink-primary">{opponent?.name ?? "Unknown opponent"}</span>
            {opponent?.kind === "bot" ? (
              <span className="shrink-0 rounded-pill bg-surface-inset px-ui-2 type-caption text-ink-secondary">Bot</span>
            ) : null}
          </span>
        </span>
        <span className="col-start-3 row-start-1 flex items-center gap-ui-2 justify-self-end md:contents">
          <ResultChip result={game.result} className="md:col-start-1 md:row-start-1 md:justify-self-start">
            {resultLabel(game.result)}
          </ResultChip>
          <span className="type-action-small text-ink-primary md:col-start-3 md:row-start-1" aria-label={scoreLabel(game.score, game.result)}>
            {formatScore(game.score)}
          </span>
        </span>
        <span className="col-span-2 col-start-2 row-start-2 flex flex-wrap gap-x-ui-1 type-caption text-ink-secondary md:contents md:type-body-small">
          {turns || ending ? (
            <span className="md:col-start-4 md:row-start-1 md:type-body-small">
              {[turns, ending].filter(Boolean).join(" · ")}
            </span>
          ) : null}
          {turns || ending ? <Separator /> : null}
          <time dateTime={game.finishedAt} className="md:col-start-5 md:row-start-1 md:type-body-small">
            {formatGameDate(game.finishedAt, now)}
          </time>
        </span>
        <ChevronRightIcon aria-hidden="true" className="hidden h-4 w-4 text-ink-muted md:col-start-6 md:row-start-1 md:block" />
      </a>
    </li>
  );
}

export function ProfileGameColumns() {
  return (
    <div aria-hidden="true" className={`hidden px-ui-3 type-caption text-ink-secondary md:grid ${ROW_GRID}`}>
      <span className="md:col-start-1">Result</span>
      <span className="md:col-start-2">Opponent</span>
      <span className="md:col-start-3">Score</span>
      <span className="md:col-start-4">Length</span>
      <span className="md:col-start-5">Date</span>
    </div>
  );
}

export function ProfileGameList({ games, now, label }) {
  return (
    <ul aria-label={label} className="flex flex-col gap-ui-0.5 md:gap-ui-1">
      {games.map((game) => (
        <ProfileGameRow key={game.archivedMatchId} game={game} now={now} />
      ))}
    </ul>
  );
}
