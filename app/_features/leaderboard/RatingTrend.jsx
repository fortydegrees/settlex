import React from "react";
import "./rating.css";

export function ratingChangeInk(change) {
  if (change > 0) return "text-ink-positive";
  if (change < 0) return "text-ink-danger";
  return "text-ink-secondary";
}

export function RatingSparkline({ points = [], width = 56, height = 20, className }) {
  if (points.length < 2) return null;

  let low = points[0].rating;
  let high = low;
  for (const { rating } of points) {
    low = Math.min(low, rating);
    high = Math.max(high, rating);
  }
  const range = high - low;
  const path = points.map(({ rating }, index) => {
    // Space recorded observations evenly. The baseline and first result
    // share a timestamp, and both should remain visible on the axis-free chart.
    const position = index / (points.length - 1);
    const x = 2 + position * (width - 4);
    const y = range ? 2 + (high - rating) / range * (height - 4) : height / 2;
    return `${index === 0 ? "M" : "L"}${x.toFixed(2)} ${y.toFixed(2)}`;
  }).join(" ");

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className={className} aria-hidden="true">
      <path d={path} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function RatingTrend({ trend, className = "", includePeriod = false }) {
  const change = trend?.change ?? null;
  const ink = ratingChangeInk(change);
  const label = change === null ? "No rating history" : change > 0 ? `Up ${change}` : change < 0 ? `Down ${-change}` : "No change";
  const value = change === null ? "—" : change > 0 ? `+${change}` : change < 0 ? `−${-change}` : "0";

  return (
    <span className={`inline-flex items-center gap-ui-2 tabular-nums ${ink} ${className}`}>
      {change !== null ? <RatingSparkline points={trend.points} className="shrink-0" /> : null}
      <span className="whitespace-nowrap">
        <span className="sr-only">{label} in the last 30 days</span>
        <span aria-hidden="true">
          {value}
          {includePeriod && change !== null ? (
            <>
              <span className="settlehex-ui-rating-period"> in 30 days</span>
              <span className="settlehex-ui-rating-period-compact"> · 30d</span>
            </>
          ) : null}
        </span>
      </span>
    </span>
  );
}
