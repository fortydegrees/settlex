import React from "react";
import Link from "next/link";

const RECORDS = [
  ["rated", "Rated · vs people"],
  ["bots", "Unrated · vs bots"],
  ["lobby", "Unrated · custom games"],
];

function RatingHistory({ ratings }) {
  const peak = Math.max(...ratings);
  const floor = Math.floor((Math.min(...ratings) - 3) / 25) * 25;
  const step = Math.max(25, Math.ceil((peak - floor) / 3 / 25) * 25);
  const ceiling = floor + 3 * step;
  const y = value => 12 + 126 * (ceiling - value) / (ceiling - floor);
  const x = index => ratings.length > 1 ? 44 + 484 * index / (ratings.length - 1) : 44;
  const end = ratings.length - 1;
  return (
    <figure className="min-w-0">
      <figcaption className="type-caption text-ink-secondary">
        Rating over the last {ratings.length} rated {ratings.length === 1 ? "game" : "games"}
      </figcaption>
      <svg viewBox="0 0 540 151" className="mt-ui-2 w-full" role="img"
        aria-label={`Post-game ratings from ${ratings[0]} to ${ratings[end]}. Highest in this period ${peak}.`}>
        {[ceiling, ceiling - step, floor + step, floor].map(value => (
          <g key={value}>
            <text x="0" y={y(value)} dy=".34em" className="fill-current type-action-small text-ink-secondary">{value}</text>
            <line x1="36" x2="534" y1={y(value)} y2={y(value)} stroke="var(--settlehex-ui-chart-grid)" />
          </g>
        ))}
        <polyline points={ratings.map((v, i) => `${x(i)},${y(v)}`).join(" ")} fill="none"
          stroke="var(--settlehex-ui-text-link)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={x(ratings.indexOf(peak))} cy={y(peak)} r="4" fill="var(--settlehex-ui-chart-cursor)" />
        <circle cx={x(end)} cy={y(ratings[end])} r="4" fill="var(--settlehex-ui-text-link)" />
      </svg>
    </figure>
  );
}

export function ProfileRating({ rating, records }) {
  const delta = rating.trend.change;
  const deltaClass = delta > 0 ? "bg-surface-positive text-ink-positive"
    : delta < 0 ? "bg-surface-hud-badge-danger text-ink-danger" : "bg-surface-inset text-ink-secondary";
  return (
    <section aria-label="Duel rating" className="settlehex-ui-pane p-ui-4 sm:p-ui-6">
      <div className="grid items-center gap-ui-5 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:gap-ui-8">
        <div>
          <h2 className="settlehex-ui-label">Duel rating</h2>
          <div className="mt-ui-1 flex flex-wrap items-center gap-ui-3">
            <span className="type-result-name-title tabular-nums" aria-label={rating.provisional ? `${rating.label.slice(0, -1)}, provisional` : undefined}>{rating.label}</span>
            {delta != null && <span className={`rounded-pill px-ui-2.5 py-ui-0.5 type-action-small tabular-nums ${deltaClass}`}>
              {delta > 0 ? "+" : delta < 0 ? "−" : ""}{Math.abs(delta)} in 30 days
            </span>}
          </div>
          {rating.provisional && <p className="mt-ui-2 type-body-small text-ink-secondary">
            {rating.ratedGames === 0 ? "No rated duels yet. Public matchmaking games count."
              : rating.ratedGames < 9 ? `Provisional · ${rating.ratedGames} of about 9 rated games played.`
                : "Provisional · play more rated duels to settle this rating."}
          </p>}
          <dl className="mt-ui-4 grid grid-cols-3 gap-ui-2">
            {[
              ["Rank", rating.rank == null ? "Unranked" : `#${rating.rank}`],
              ["Peak", rating.peak ?? "—"], ["Rated games", rating.ratedGames],
            ].map(([name, value]) => <div className="settlehex-ui-inset p-ui-2.5 sm:p-ui-3" key={name}>
              <dt className="type-caption text-ink-secondary">{name}</dt>
              <dd className="mt-ui-0.5 type-action tabular-nums">{name === "Rank" && rating.rank != null
                ? <Link href="/leaderboard" className="settlehex-ui-focus settlehex-ui-link text-ink-link">{value}</Link> : value}</dd>
            </div>)}
          </dl>
        </div>
        {rating.history.length > 0 && <RatingHistory ratings={rating.history} />}
      </div>
      {records && <dl className="mt-ui-5 grid gap-ui-2 sm:grid-cols-3 sm:gap-ui-4">
        {RECORDS.map(([key, label]) => <div key={key} className="flex items-baseline justify-between gap-ui-2 border-t border-edge-subtle pt-ui-2 sm:block">
          <dt className="type-caption text-ink-secondary">{label}</dt>
          <dd className="type-action-small tabular-nums">{records[key].wins} won · {records[key].losses} lost</dd>
        </div>)}
      </dl>}
    </section>
  );
}
