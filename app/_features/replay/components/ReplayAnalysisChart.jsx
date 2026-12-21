"use client";

import React, { useMemo } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from "recharts";
import { getPlayerNameHex } from "../../theme/playerColors";
import { useReplayKeyRepeat } from "../useReplayKeyRepeat";
import {
  ReplayChartCursor,
  REPLAY_CHART_MARGIN,
  getReplayChartKeyboardSeekIndex,
  getReplayEventIndexAtChartX,
} from "./ReplayScoreChart";

const FALLBACK_COLORS = ["#f59e0b", "#3b82f6", "#22c55e", "#a855f7"];
const getPlayerChartColor = (player, playerIndex) =>
  getPlayerNameHex(player.color) ?? FALLBACK_COLORS[playerIndex % FALLBACK_COLORS.length];

export const ANALYSIS_CHART_MODES = {
  luck: {
    label: "Dice luck over the replay",
    field: "luckSoFar",
    // Cards received minus cards expected, so far.
    format: (value) => `${value > 0 ? "+" : value < 0 ? "−" : ""}${Math.abs(value).toFixed(1)} cards`,
  },
  production: {
    label: "Expected cards per roll over the replay",
    field: "rate",
    format: (value) => `${value.toFixed(2)} / roll`,
  },
};

/**
 * One sample per roll, plus an opening zero, keyed by replay event so the
 * chart shares the score chart's seek axis. Values hold between rolls.
 */
export function getAnalysisChartData(analysis, mode = "luck") {
  const { field } = ANALYSIS_CHART_MODES[mode] ?? ANALYSIS_CHART_MODES.luck;
  const ids = analysis?.players?.map(({ id }) => id) ?? [];
  const samples = (analysis?.rolls ?? [])
    .filter((roll) => Number.isInteger(roll.eventIndex))
    .map((roll) => ({
      eventIndex: roll.eventIndex,
      valuesByPlayerId: Object.fromEntries(ids.map((id) => [id, roll.byPlayer[id]?.[field] ?? null])),
    }));
  if (!samples.length) return [];
  // Luck starts level; production starts at the first roll's rate (the
  // position after setup), so the line has no misleading climb from zero.
  const opening = mode === "luck"
    ? Object.fromEntries(ids.map((id) => [id, 0]))
    : samples[0].valuesByPlayerId;
  return [{ eventIndex: 0, valuesByPlayerId: opening }, ...samples.filter(({ eventIndex }) => eventIndex > 0)];
}

export function getAnalysisValueAt(data, eventIndex) {
  return data.findLast((sample) => sample.eventIndex <= eventIndex)?.valuesByPlayerId ?? {};
}

const AnalysisPlot = React.memo(function AnalysisPlot({ players, data, mode, turnStarts, eventCount }) {
  const turnByEventIndex = useMemo(
    () => Object.fromEntries(turnStarts.map((item) => [item.eventIndex, item.turn])),
    [turnStarts]
  );
  const values = data.flatMap((sample) => Object.values(sample.valuesByPlayerId).filter(Number.isFinite));
  const span = Math.max(1, ...values.map(Math.abs));
  const domain = mode === "luck" ? [-Math.ceil(span), Math.ceil(span)] : [0, Math.ceil(span * 4) / 4];

  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={REPLAY_CHART_MARGIN} accessibilityLayer={false}>
        <CartesianGrid stroke="var(--settlehex-ui-chart-grid)" vertical={false} />
        <XAxis
          type="number"
          dataKey="eventIndex"
          domain={[0, Math.max(eventCount - 1, 0)]}
          ticks={turnStarts.map((item) => item.eventIndex)}
          allowDataOverflow
          tickFormatter={(eventIndex) => {
            const turn = turnByEventIndex[eventIndex];
            if (turn == null) return "";
            return turn === 0 ? "Setup" : `T${turn}`;
          }}
          tick={{ className: "settlehex-ui-chart-tick" }}
          axisLine={false}
          tickLine={false}
        />
        <YAxis
          allowDataOverflow
          domain={domain}
          tick={{ className: "settlehex-ui-chart-tick" }}
          tickFormatter={(value) => (mode === "luck" && value > 0 ? `+${value}` : `${value}`)}
          axisLine={false}
          tickLine={false}
          width={30}
        />
        {mode === "luck" ? <ReferenceLine y={0} stroke="var(--settlehex-ui-chart-cursor)" strokeDasharray="3 3" /> : null}
        {players.map((player, playerIndex) => (
          <Line
            key={player.id}
            type="stepAfter"
            dataKey={(sample) => sample.valuesByPlayerId?.[player.id]}
            name={player.name}
            stroke={getPlayerChartColor(player, playerIndex)}
            strokeWidth={3}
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

export function ReplayAnalysisChart({
  players = [],
  analysis = null,
  mode = "luck",
  turnStarts = [],
  currentEventIndex = 0,
  eventCount = 0,
  perspectiveId = null,
  onSeek,
}) {
  const allowKeyStep = useReplayKeyRepeat();
  const config = ANALYSIS_CHART_MODES[mode] ?? ANALYSIS_CHART_MODES.luck;
  const data = useMemo(() => getAnalysisChartData(analysis, mode), [analysis, mode]);
  const current = getAnalysisValueAt(data, currentEventIndex);
  if (!players.length || !data.length) {
    return <p className="type-caption text-ink-secondary">No production rolls yet.</p>;
  }

  const handleChartClick = (event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    onSeek?.(getReplayEventIndexAtChartX({ clientX: event.clientX, rectLeft: rect.left, rectWidth: rect.width, eventCount }));
  };
  const handleChartKeyDown = (event) => {
    const eventIndex = getReplayChartKeyboardSeekIndex({ key: event.key, currentEventIndex, eventCount });
    if (eventIndex == null) return;
    event.preventDefault();
    event.stopPropagation();
    if (allowKeyStep(event)) onSeek?.(eventIndex);
  };

  return (
    <section aria-label={config.label}>
      <div
        className="settlehex-ui-focus relative h-40 w-full cursor-pointer"
        role="slider"
        tabIndex={0}
        aria-label={config.label}
        aria-valuemin="0"
        aria-valuemax={Math.max(eventCount - 1, 0)}
        aria-valuenow={currentEventIndex}
        aria-valuetext={`Event ${currentEventIndex + 1} of ${Math.max(eventCount, 1)}`}
        onClick={handleChartClick}
        onKeyDown={handleChartKeyDown}
      >
        <AnalysisPlot players={players} data={data} mode={mode} turnStarts={turnStarts} eventCount={eventCount} />
        <ReplayChartCursor currentEventIndex={currentEventIndex} eventCount={eventCount} axisHeight={30} />
      </div>

      <ul className="mt-ui-2.5 space-y-ui-0.5 type-caption text-ink-secondary">
        {players.map((player, playerIndex) => {
          const value = current[player.id];
          const isPerspective = (player.id ?? null) === (perspectiveId ?? null);
          return (
            <li key={player.id} className="flex min-h-[1.375rem] min-w-0 items-center gap-ui-2">
              <span className="h-2.5 w-2.5 shrink-0 rounded-pill"
                style={{ "--settlehex-analysis-seat": getPlayerChartColor(player, playerIndex), backgroundColor: "var(--settlehex-analysis-seat)" }} aria-hidden="true" />
              <span className={`min-w-0 flex-1 truncate ${isPerspective ? "type-action-small text-ink-primary" : "type-label"}`}>
                {player.name}
              </span>
              <span className="shrink-0 type-action-small tabular-nums text-ink-primary">
                {Number.isFinite(value) ? config.format(value) : "—"}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
