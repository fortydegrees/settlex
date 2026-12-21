"use client";

import React, { useMemo } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from "recharts";
import { Presence } from "../../../ui/Presence";
import { getPlayerNameHex } from "../../theme/playerColors";
import { useReplayKeyRepeat } from "../useReplayKeyRepeat";

const FALLBACK_COLORS = ["#f59e0b", "#3b82f6", "#22c55e", "#a855f7"];
const PLOT_LEFT = 30;
const PLOT_RIGHT = 8;

const getPlayerChartColor = (player, playerIndex) =>
  getPlayerNameHex(player.color) ??
  FALLBACK_COLORS[playerIndex % FALLBACK_COLORS.length];

export const getReplayEventIndexAtChartX = ({
  clientX,
  rectLeft,
  rectWidth,
  eventCount,
}) => {
  const finalEventIndex = Math.max(eventCount - 1, 0);
  const plotWidth = Math.max(rectWidth - PLOT_LEFT - PLOT_RIGHT, 1);
  const ratio = Math.min(
    Math.max((clientX - rectLeft - PLOT_LEFT) / plotWidth, 0),
    1
  );
  return Math.round(ratio * finalEventIndex);
};

export const getReplayChartKeyboardSeekIndex = ({
  key,
  currentEventIndex,
  eventCount,
}) => {
  const finalEventIndex = Math.max(eventCount - 1, 0);
  if (key === "Home") return 0;
  if (key === "End") return finalEventIndex;
  const isDecrement = key === "ArrowLeft" || key === "ArrowDown";
  const isIncrement = key === "ArrowRight" || key === "ArrowUp";
  if (!isDecrement && !isIncrement) return null;
  const direction = isDecrement ? -1 : 1;
  return Math.min(
    Math.max(currentEventIndex + direction, 0),
    finalEventIndex
  );
};

export const getVisibleReplayScoreData = ({
  scoreSeries = [],
  turnStarts = [],
  currentEventIndex = 0,
}) => ({
  visibleScoreSeries: scoreSeries,
  visibleTurnStarts: turnStarts,
  currentScores:
    scoreSeries.findLast((sample) => sample.eventIndex <= currentEventIndex)
      ?.scoresByPlayerId ?? {},
});

export const REPLAY_CHART_MARGIN = { top: 8, right: PLOT_RIGHT, bottom: 4, left: 0 };
const plotPosition = (eventIndex, eventCount) =>
  (100 * eventIndex / Math.max(eventCount - 1, 1)) + "%";

// Preview a move on the same time and score scales as the plot, independently
// of the current replay cursor. Percentages also track resizes of the tray.
export function getReplayMomentPosition({ moment, scoreSeries, eventCount, maxScore }) {
  if (!moment || maxScore <= 0) return null;
  const sample = scoreSeries.find(item => item.eventIndex === moment.eventIndex);
  const score = sample?.scoresByPlayerId?.[moment.playerId];
  if (!Number.isFinite(score)) return null;
  return {
    left: plotPosition(moment.eventIndex, eventCount),
    bottom: (100 * score / maxScore) + "%",
  };
}

// Same plot bounds as Recharts, independent of its data and scale calculations.
export function ReplayChartCursor({ currentEventIndex, eventCount, axisHeight = 0, children }) {
  const x = plotPosition(currentEventIndex, eventCount);
  return (
    <div className="pointer-events-none absolute" aria-hidden="true"
      style={{ left: PLOT_LEFT, right: PLOT_RIGHT, top: REPLAY_CHART_MARGIN.top,
        bottom: axisHeight + REPLAY_CHART_MARGIN.bottom }}>
      <svg width="100%" height="100%" className="overflow-visible">
        <line x1={x} x2={x} y1="0" y2="100%" stroke="var(--settlehex-ui-chart-cursor)" strokeWidth={2} />
      </svg>
      {children}
    </div>
  );
}

const ScorePlot = React.memo(function ScorePlot({
  players, scoreSeries, eventCount, maxScore,
}) {
  const yTickStep = Math.max(Math.ceil(maxScore / 5), 1);
  const yTicks = Array.from(
    { length: Math.floor(maxScore / yTickStep) + 1 },
    (_, index) => index * yTickStep
  );
  // Leave enough room for the final label on a short plot (e.g. 12 and 13).
  if (maxScore - yTicks.at(-1) < yTickStep / 2) yTicks.pop();
  yTicks.push(maxScore);
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart
        data={scoreSeries}
        margin={REPLAY_CHART_MARGIN}
        accessibilityLayer={false}
      >
        <CartesianGrid
          stroke="var(--settlehex-ui-chart-grid)"
          vertical={false}
        />
        <XAxis
          type="number"
          dataKey="eventIndex"
          domain={[0, Math.max(eventCount - 1, 0)]}
          allowDataOverflow
          hide
        />
        <YAxis
          allowDecimals={false}
          allowDataOverflow
          domain={[0, maxScore]}
          interval={0}
          ticks={yTicks}
          tick={{ className: "settlehex-ui-chart-tick" }}
          axisLine={false}
          tickLine={false}
          width={PLOT_LEFT}
        />
        {players.map((player, playerIndex) => (
          <Line
            key={player.id}
            type="stepAfter"
            dataKey={(sample) => sample.scoresByPlayerId?.[player.id]}
            name={player.name}
            stroke={getPlayerChartColor(player, playerIndex)}
            strokeWidth={2.5}
            strokeDasharray={[undefined, "6 3", "2 3", "9 3 2 3"][playerIndex]}
            dot={false}
            activeDot={false}
            isAnimationActive={false}
            connectNulls
          />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
});

export function ReplayScoreChart({
  players = [],
  scoreSeries = [],
  turnStarts = [],
  currentEventIndex = 0,
  eventCount = scoreSeries.length,
  victoryTarget = 10,
  perspectiveId = null,
  onSeek,
  preview = null,
  children,
  includeCards = false,
}) {
  const allowKeyStep = useReplayKeyRepeat();
  const { visibleScoreSeries, visibleTurnStarts, currentScores } =
    getVisibleReplayScoreData({
      scoreSeries,
      turnStarts,
      currentEventIndex,
    });
  const turn = visibleTurnStarts.findLast(item => item.eventIndex <= currentEventIndex)?.turn;
  const maxScore = useMemo(() => {
    const scores = visibleScoreSeries.flatMap(sample =>
      Object.values(sample.scoresByPlayerId ?? {}).filter(Number.isFinite)
    );
    return scores.length ? Math.max(victoryTarget, ...scores) : null;
  }, [visibleScoreSeries, victoryTarget]);
  const handleChartClick = (event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    onSeek?.(
      getReplayEventIndexAtChartX({
        clientX: event.clientX,
        rectLeft: rect.left,
        rectWidth: rect.width,
        eventCount,
      })
    );
  };
  const handleChartKeyDown = (event) => {
    const eventIndex = getReplayChartKeyboardSeekIndex({
      key: event.key,
      currentEventIndex,
      eventCount,
    });
    if (eventIndex == null) return;
    event.preventDefault();
    event.stopPropagation();
    if (allowKeyStep(event)) onSeek?.(eventIndex);
  };

  if (
    players.length === 0 ||
    scoreSeries.length === 0 ||
    maxScore == null
  ) {
    return null;
  }

  const previewPosition = getReplayMomentPosition({
    moment: preview?.moment, scoreSeries: visibleScoreSeries, eventCount, maxScore,
  });
  return (
    <section aria-label={includeCards ? "Victory points including cards" : "Public victory points"}>
      <div
        className="settlehex-ui-focus relative h-28 w-full cursor-pointer"
        data-replay-score-chart="true"
        role="slider"
        tabIndex={0}
        aria-label="Replay victory point timeline"
        aria-valuemin="0"
        aria-valuemax={Math.max(eventCount - 1, 0)}
        aria-valuenow={currentEventIndex}
        aria-valuetext={`${turn ? `Turn ${turn}, ` : ""}event ${currentEventIndex + 1} of ${Math.max(
          eventCount,
          1
        )}`}
        onClick={handleChartClick}
        onKeyDown={handleChartKeyDown}
      >
        <ScorePlot players={players} scoreSeries={visibleScoreSeries}
          eventCount={eventCount} maxScore={maxScore} />
        <ReplayChartCursor currentEventIndex={currentEventIndex} eventCount={eventCount}>
          <Presence show={Boolean(previewPosition)} className="absolute inset-0">
            {previewPosition && (
              <span className="absolute mb-ui-0.5 origin-bottom -translate-x-1/2 scale-90 drop-shadow-sm"
                style={previewPosition}>
                {preview.icon}
              </span>
            )}
          </Presence>
        </ReplayChartCursor>
      </div>

      <ul className="mt-ui-1 grid grid-cols-2 gap-x-ui-3 gap-y-ui-1 type-caption text-ink-secondary">
        {players.map((player, playerIndex) => {
          const isPerspective =
            (player.id ?? null) === (perspectiveId ?? null);
          return (
            <li
              key={player.id}
              className="flex min-h-[1.375rem] min-w-0 items-center gap-ui-1"
            >
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-pill"
                style={{
                  backgroundColor: getPlayerChartColor(player, playerIndex),
                }}
                aria-hidden="true"
              />
              <span
                className={`min-w-0 flex-1 truncate ${
                  isPerspective ? "type-action-small text-ink-primary" : "type-label"
                }`}
              >
                {player.name}
              </span>
              <span className="shrink-0 type-action-small tabular-nums text-ink-primary">
                {currentScores[player.id] ?? "—"} VP
              </span>
            </li>
          );
        })}
      </ul>
      {children}
    </section>
  );
}
