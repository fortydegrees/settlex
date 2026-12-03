import React from "react";
import { formLabel, formatSplit, formatWinRate, resultLabel } from "./profileFormat";

function StatTile({ label, children, className = "" }) {
  return (
    <div className={`settlehex-ui-inset p-ui-3 sm:p-ui-4 ${className}`}>
      <dt className="settlehex-ui-label">{label}</dt>
      <dd className="mt-ui-1.5 sm:mt-ui-2">{children}</dd>
    </div>
  );
}

function RecentForm({ form }) {
  if (form.length === 0) {
    return <p className="type-body-small text-ink-secondary sm:pt-ui-1">No games yet</p>;
  }
  return (
    <span role="img" aria-label={formLabel(form)} className="flex flex-wrap gap-ui-1 sm:pt-ui-1">
      {form.map((result, index) => (
        <span
          key={index}
          aria-hidden="true"
          className={`flex h-6 w-5 items-center justify-center rounded-small type-caption ${
            result === "win" ? "bg-surface-positive text-ink-positive" : "bg-surface-solid text-ink-secondary"
          }`}
        >
          {resultLabel(result).charAt(0)}
        </span>
      ))}
    </span>
  );
}

export function ProfileStats({ summary, recentForm }) {
  const split = formatSplit(summary);
  return (
    <section aria-label="Results" className="settlehex-ui-pane p-ui-3 sm:p-ui-4">
      <dl className="grid grid-cols-3 gap-ui-2 sm:gap-ui-3 md:grid-cols-[1fr_1fr_1fr_minmax(15.5rem,1.4fr)]">
        <StatTile label="Games">
          <span className="type-page text-ink-primary">{summary.totalGames}</span>
        </StatTile>
        <StatTile label="Wins">
          <span className="type-page text-ink-primary">{summary.wins}</span>
        </StatTile>
        <StatTile label="Win rate">
          <span className={`type-page ${summary.winRate == null ? "text-ink-secondary" : "text-ink-primary"}`}>
            {formatWinRate(summary.winRate)}
          </span>
        </StatTile>
        <StatTile label={recentForm.length > 0 ? `Last ${recentForm.length}` : "Recent form"} className="col-span-3 md:col-span-1">
          <RecentForm form={recentForm} />
        </StatTile>
      </dl>
      {split ? <p className="mt-ui-3 px-ui-1 type-body-small text-ink-secondary">{split}</p> : null}
    </section>
  );
}
