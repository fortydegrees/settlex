"use client";

import { memo, useLayoutEffect, useRef, useState } from "react";
import Image from "next/image";
import { ChevronRightIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { Button } from "../../../ui/Button";
import { Tooltip, TooltipProvider } from "../../../ui/Tooltip";
import { Dialog } from "../../../ui/Dialog";
import { IconButton } from "../../../ui/IconButton";
import { observeElementSize } from "../../../ui/observeElementSize";
import { getPlayerNameHex, normalizePlayerColorId } from "../../theme/playerColors";
import { getPieceSvgPath } from "../../theme/pieceAssets";
import { DEFAULT_THEME_ID, getResourceIconPath, RESOURCE_ICON_FILES_BY_RESOURCE } from "../../theme/themes";
import { DEV_CARD_SVGS, DEV_CARD_TEXT } from "../cards/devCardDisplayUtils";
import { getMatchResult } from "../model/matchResult";
import { layoutDevCards } from "./devCardTimeline";
import styles from "./MatchStatsSheet.module.css";
import pointsStyles from "./MatchPointsCard.module.css";

const POINT_SOURCES = [
  { key: "settlements", label: "Settlements", piece: "settlement", tone: "settlements" },
  { key: "cities", label: "Cities", piece: "city", tone: "cities" },
  { key: "longestRoad", label: "Longest Road", icon: "/svgs/icon_longest_road.svg", tone: "award" },
  { key: "largestArmy", label: "Largest Army", icon: "/svgs/icon_largest_army.svg", tone: "award" },
  { key: "victoryCards", label: "Development cards", icon: DEV_CARD_SVGS.victoryPoint, tone: "award" },
];
const ROBBER_METRICS = [
  { key: "sevensRolled", label: "Sevens rolled" },
  { key: "robbedOnSeven", label: "Robbed on a 7" },
  { key: "robbedByKnight", label: "Robbed by a knight" },
  { key: "discarded", label: "Discarded" },
  { key: "blockedByRobber", label: "Blocked by robber" },
];
const getResourceMetrics = (themeId) => Object.keys(RESOURCE_ICON_FILES_BY_RESOURCE).map(
  (key) => ({ key, label: key, icon: getResourceIconPath(themeId, key) })
);
const MODE_LABELS = { duel: "1v1", "standard-3p": "3 players", "standard-4p": "4 players" };
const DEV_BACK = "/svgs/cards/development/card_devcardback.svg";
const AWARDS = {
  longestRoad: { name: "Longest Road", icon: "/svgs/icon_longest_road.svg" },
  largestArmy: { name: "Largest Army", icon: "/svgs/icon_largest_army.svg" },
};
const SCORE_DASHES = [undefined, "7 5", "9 3 2 3", "2 4"];
const DATE_FORMAT = new Intl.DateTimeFormat("en-GB", {
  day: "numeric", month: "short", timeZone: "UTC",
});

const showValue = (value) => value ?? "—";

function getSeatInk(color) {
  const id = normalizePlayerColorId(color);
  if (id === "white" || id === "silver") return "var(--settlehex-ui-text-secondary)";
  const hex = getPlayerNameHex(id);
  if (id === "red" || id === "royal") return hex;
  return hex
    ? `color-mix(in srgb, ${hex} 74%, var(--settlehex-ui-text-primary))`
    : "var(--settlehex-ui-text-secondary)";
}

function getScoreDashes(color, index) {
  const id = normalizePlayerColorId(color);
  if (id === "white" || id === "silver") return undefined;
  if (id === "royal" && index === 0) return "9 3";
  return SCORE_DASHES[index];
}

function getPieceIcon(piece, color) {
  const id = normalizePlayerColorId(color);
  const hasPieceColor = !id.startsWith("#") && getPlayerNameHex(id);
  return getPieceSvgPath(piece, hasPieceColor ? id : "white");
}

function formatDuration(ms) {
  if (!Number.isFinite(ms) || ms < 0) return "—";
  const seconds = Math.floor(ms / 1000);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  return [hours > 0 && `${hours}h`, (minutes > 0 || hours > 0) && `${minutes}m`, `${seconds % 60}s`]
    .filter(Boolean).join(" ");
}

function formatEndDate(endedAt) {
  if (endedAt == null) return null;
  const date = new Date(endedAt);
  return Number.isNaN(date.getTime()) ? null : DATE_FORMAT.format(date);
}

function getTurnTicks(turns) {
  if (turns <= 1) return [1];
  const magnitude = 10 ** Math.floor(Math.log10(turns / 4));
  const interval = Math.max(1, Math.round(turns / (4 * magnitude)) * magnitude);
  const ticks = [1];
  for (let turn = interval; turn < turns - interval / 2; turn += interval) {
    if (turn > 1) ticks.push(turn);
  }
  ticks.push(turns);
  return ticks;
}

function StatsCard({ title, aside, className = "", children }) {
  return (
    <section aria-label={title} className={`${styles.card} ${className}`}>
      <header className={styles.cardHeader}>
        <h3 className="type-action">{title}</h3>
        {aside}
      </header>
      {children}
    </section>
  );
}

function PointsCard({ players }) {
  const totals = players.map((player) =>
    POINT_SOURCES.reduce((sum, source) => sum + (player.points[source.key] ?? 0), 0)
  );
  const scale = Math.max(1, ...players.map((player) => player.score ?? 0), ...totals);

  return (
    <StatsCard title="Victory points" className={pointsStyles.pointsCard}>
      <ul className={pointsStyles.scoreRows}>
        {players.map((player, playerIndex) => {
          const sources = POINT_SOURCES.filter(({ key }) => player.points[key] > 0);
          return (
            <li key={player.id}
              style={{ "--settlehex-stats-seat": getSeatInk(player.color), "--score-width": `${totals[playerIndex] * 100 / scale}%` }}>
              <p className={`type-action-small ${styles.seatName}`}>{player.name} ({showValue(player.score)} VP)</p>
              {totals[playerIndex] > 0 && (
                <>
                  <div className={`${pointsStyles.scoreBar} ${pointsStyles.phoneBar}`} aria-hidden="true">
                    {sources.map((source) => (
                      <span key={source.key} className={pointsStyles.scoreSegment}
                        data-tone={source.tone} style={{ "--source-points": player.points[source.key] }} />
                    ))}
                  </div>
                  <div className={pointsStyles.scoreBar}>
                    {sources.map((source) => {
                      const value = player.points[source.key];
                      const title = `${source.label} · ${value} VP`;
                      return (
                        <span key={source.key} className={`type-action-small ${pointsStyles.scoreSegment}`}
                          data-tone={source.tone} title={title} style={{ "--source-points": value }}
                        >
                          <Image src={source.icon ?? getPieceIcon(source.piece, player.color)} alt="" width={18} height={18} />
                          <span aria-hidden="true">{value}</span>
                          <span className="sr-only">{title}</span>
                        </span>
                      );
                    })}
                  </div>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </StatsCard>
  );
}

function PointsByTurnCard({ players, turns, moments, onWatchMoment }) {
  const maxTurn = Math.max(turns, 1);
  const maxPoints = Math.max(1, ...players.flatMap((player) => [
    player.score ?? 0, ...player.pointsByTurn.map(({ points }) => points),
  ]));
  const scoreScale = Math.max(10, Math.ceil(maxPoints / 5) * 5);
  const x = (turn) => 34 + 514 * Math.min(turn / maxTurn, 1);
  const y = (points) => 167 - 148 * points / scoreScale;
  const yTicks = Array.from({ length: scoreScale / 5 + 1 }, (_, index) => index * 5);
  const markers = moments.flatMap((moment) => {
    const player = players.find(({ id }) => id === moment.playerId);
    const sample = player?.pointsByTurn.findLast(({ turn }) => turn <= moment.turn);
    if (!sample) return [];
    return [{ moment, px: x(moment.turn), py: y(sample.points), ink: getSeatInk(player.color) }];
  });

  return (
    <StatsCard title="Points by turn" aside={
      <ul className={styles.legend}>
        {players.map((player, index) => (
          <li key={player.id} className="type-caption"
            style={{ "--settlehex-stats-seat": getSeatInk(player.color) }}>
            <span className={styles.legendMark} data-dashed={Boolean(getScoreDashes(player.color, index))} aria-hidden="true" />
            {player.name}
          </li>
        ))}
      </ul>
    }>
      <figure className={styles.scoreChart}>
        <svg viewBox="0 0 560 192" aria-hidden="true" className={styles.chart}>
          {yTicks.map((value) => (
            <g key={value}>
              <line x1={34} x2={548} y1={y(value)} y2={y(value)} className={styles.gridLine} />
              <text x={26} y={y(value)} dy=".32em" textAnchor="end" className="type-chart-tick">{value}</text>
            </g>
          ))}
          {getTurnTicks(maxTurn).map((turn) => (
            <text key={turn} x={x(turn)} y={185} textAnchor={turn === maxTurn ? "end" : "middle"} className="type-chart-tick">T{turn}</text>
          ))}
          {players.map((player, index) => {
            const samples = player.pointsByTurn;
            if (!samples.length) return null;
            const start = samples[0];
            const end = samples.at(-1);
            const path = [
              `M ${x(start.turn)} ${y(start.points)}`,
              ...samples.slice(1).map(({ turn, points }) => `H ${x(turn)} V ${y(points)}`),
              `H ${x(maxTurn)}`,
            ].join(" ");
            return (
              <g key={player.id} stroke={getSeatInk(player.color)} fill="none">
                <path d={path} strokeWidth={3} strokeLinejoin="round" strokeDasharray={getScoreDashes(player.color, index)} />
                <circle cx={x(maxTurn)} cy={y(end.points)} r={4} fill={getSeatInk(player.color)} />
              </g>
            );
          })}
        </svg>
        <TooltipProvider delay={150}>
          {markers.map(({ moment, px, py, ink }) => {
            const label = `Replay turn ${moment.turn} · ${moment.title}`;
            return <Tooltip key={`${moment.kind}-${moment.eventIndex}`} label={label} triggerAriaLabel={label}>
              <button type="button" className={`${styles.pin} settlehex-ui-focus`}
                style={{ left: `${100 * px / 560}%`, top: `${100 * py / 192}%`, "--settlehex-stats-seat": ink }}
                disabled={!onWatchMoment || !Number.isInteger(moment.eventIndex)}
                onClick={() => onWatchMoment(moment.eventIndex)} />
            </Tooltip>;
          })}
        </TooltipProvider>
        <figcaption className="sr-only">
          {players.map((player) => {
            const changes = player.pointsByTurn.filter(
              (sample, index, list) => index === 0 || list[index - 1].points !== sample.points
            );
            const values = changes.map(({ turn, points }) => `turn ${turn}, ${points} points`).join("; ");
            return <p key={player.id}>{player.name}: {values || "No turns recorded"}.</p>;
          })}
        </figcaption>
      </figure>
    </StatsCard>
  );
}

function MetricLabel({ metric }) {
  return metric.icon ? <Image className={styles.resourceIcon} src={metric.icon} alt={metric.label} width={28} height={28} /> : metric.label;
}

function MetricAmount({ value, scale }) {
  return (
    <div className={styles.metricAmount} title={value == null ? "Unavailable" : undefined}>
      <span className={`type-action-large ${styles.metricValue}`}>{showValue(value)}</span>
      <span className={styles.metricTrack} aria-hidden="true">
        <span className={styles.metricBar} style={{ width: `${(value ?? 0) * 100 / scale}%` }} />
      </span>
    </div>
  );
}

function MetricComparisonCard({ title, players, metrics, resources = false }) {
  const valueFor = (player, key) => resources ? player.fromDice[key] : player[key];
  const scale = Math.max(1, ...players.flatMap((player) => metrics.map(({ key }) => valueFor(player, key) ?? 0)));
  const playerHeading = (player) => (
    <span className={`type-caption ${styles.seatName}`}>
      {player.name}{resources && <> ({showValue(player.fromDiceTotal)})</>}
    </span>
  );

  return (
    <StatsCard title={title}>
      {players.length === 2 ? (
        <table className={styles.mirrorTable} data-resources={resources}>
          <thead>
            <tr>
              <th scope="col" style={{ "--settlehex-stats-seat": getSeatInk(players[0].color) }}>
                {playerHeading(players[0])}
              </th>
              <th scope="col"><span className="sr-only">Metric</span></th>
              <th scope="col" style={{ "--settlehex-stats-seat": getSeatInk(players[1].color) }}>
                {playerHeading(players[1])}
              </th>
            </tr>
          </thead>
          <tbody>
            {metrics.map((metric) => (
              <tr key={metric.key}>
                <td style={{ "--settlehex-stats-seat": getSeatInk(players[0].color) }}>
                  <MetricAmount value={valueFor(players[0], metric.key)} scale={scale} />
                </td>
                <th scope="row" className="type-caption"><MetricLabel metric={metric} /></th>
                <td style={{ "--settlehex-stats-seat": getSeatInk(players[1].color) }}>
                  <MetricAmount value={valueFor(players[1], metric.key)} scale={scale} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <table className={styles.seatTable} data-resources={resources}>
          <thead>
            <tr>
              <th scope="col"><span className="sr-only">Player</span></th>
              {metrics.map((metric) => (
                <th scope="col" className="type-chart-tick" key={metric.key}>
                  <MetricLabel metric={metric} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {players.map((player) => (
              <tr key={player.id} style={{ "--settlehex-stats-seat": getSeatInk(player.color) }}>
                <th scope="row">{playerHeading(player)}</th>
                {metrics.map(({ key }) => (
                  <td key={key}><MetricAmount value={valueFor(player, key)} scale={scale} /></td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </StatsCard>
  );
}

function DiceCard({ dice }) {
  const highest = Math.max(0, ...dice.map(({ count, expected }) => Math.max(count, expected)));
  const scale = Math.max(2, Math.ceil(highest / 2) * 2);
  const y = (value) => 168 - (136 * value) / scale;

  return (
    <StatsCard title="Dice">
      <figure className={styles.diceChart}>
        <svg viewBox="0 0 560 192" aria-hidden="true" className={styles.chart}>
          {[0, scale / 2, scale].map((tick) => (
            <g key={tick}>
              <line x1={26} x2={554} y1={y(tick)} y2={y(tick)} className={styles.gridLine} />
              <text x={20} y={y(tick)} dy=".32em" textAnchor="end" className="type-chart-tick">{tick}</text>
            </g>
          ))}
        </svg>
        <TooltipProvider delay={100}>
          <div className={styles.diceColumns}>
            {dice.map(({ total, count, expected }) => {
              const label = `${total} rolled ${count} ${count === 1 ? "time" : "times"} · ${expected.toFixed(1)} expected`;
              return (
                <Tooltip key={total} label={label} triggerAriaLabel={label} openOnTouch sideOffset={4}>
                  <button type="button" className={`${styles.diceColumn} settlehex-ui-focus`}>
                    <svg viewBox="0 0 48 192" aria-hidden="true" className={styles.chart}>
                      <rect x={4} y={y(count)} width={40} height={168 - y(count)} rx={4} className={styles.diceBar} />
                      <line x1={3} x2={45} y1={y(expected)} y2={y(expected)}
                        strokeDasharray="2.5 2" strokeWidth={2} className={styles.expectedMark} />
                      <text x={24} y={185} textAnchor="middle" className="type-chart-tick">{total}</text>
                    </svg>
                  </button>
                </Tooltip>
              );
            })}
          </div>
        </TooltipProvider>
      </figure>
    </StatsCard>
  );
}

function DevCardTrack({ player, lanes, onWatchMoment }) {
  return (
    <div className={styles.devRow} style={{ "--settlehex-stats-seat": getSeatInk(player.color) }}>
      <h4 className={`type-caption ${styles.seatName}`}>{player.name} ({player.devCards.length})</h4>
      <div className={styles.devTimeline}>
        {lanes.map((lane, row) => (
          <div key={row} className={styles.devLane}>
            {lane.map(({ card, x, angle, index, count }, i) => {
              const { turn, eventIndex, cardType } = card;
              const name = DEV_CARD_TEXT[cardType]?.name ?? "Unknown development card";
              const order = count > 1 ? `, draw ${index + 1} of ${count}` : "";
              const label = `${name}, ${turn > 0 ? "bought on turn " + turn : "turn unknown"}${order}`;
              const actionable = onWatchMoment && Number.isInteger(eventIndex);
              // The art overlaps but adjacent hit areas meet at their midpoint.
              const left = i ? Math.min(18, (x - lane[i - 1].x) / 2) : 18;
              const right = i + 1 < lane.length ? Math.min(18, (lane[i + 1].x - x) / 2) : 18;
              return (
                <Tooltip key={i} openOnTouch={!actionable} sideOffset={8}
                  label={`${turn > 0 ? "Turn " + turn : "Turn unknown"} · ${name}`}
                  triggerAriaLabel={actionable ? `Watch ${player.name} draw ${label}` : label}>
                  <button type="button" className={`${styles.devFan} settlehex-ui-focus`}
                    style={{ left: x - left, width: left + right, "--card-centre": `${left}px`, "--card-angle": `${angle}deg` }}
                    onClick={actionable ? () => onWatchMoment(eventIndex) : undefined}>
                    <Image src={DEV_CARD_SVGS[cardType] ?? DEV_BACK} width={30} height={42} alt="" />
                  </button>
                </Tooltip>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

function DevCardsCard({ players, turns, onWatchMoment }) {
  const rule = useRef(null);
  const [width, setWidth] = useState(0);
  const hasDraws = players.some(player => player.devCards.length);
  useLayoutEffect(() => {
    if (!rule.current) return;
    if (typeof ResizeObserver === "undefined") {
      setWidth(rule.current.offsetWidth);
      return;
    }
    // A hidden, prepared sheet reports zero. Retain its last layout so the
    // scroll position isn't clamped to a shorter grid on the next open.
    return observeElementSize(rule.current, "width", next => {
      if (next > 0) setWidth(next);
    });
  }, [hasDraws]);
  const maxTurn = Math.max(turns, 1);
  const position = turn => (Math.min(Math.max(turn ?? 1, 1), maxTurn) - 1) / Math.max(maxTurn - 1, 1);
  const ruler = (
    <div className={styles.devRow} aria-hidden="true">
      <div className={styles.devTimeline}>
        <div ref={rule} className={styles.devRuler}>
          {getTurnTicks(maxTurn).map(turn => (
            <span key={turn} className="type-chart-tick" style={{ left: `${position(turn) * 100}%` }}>T{turn}</span>
          ))}
        </div>
      </div>
    </div>
  );
  const layouts = players.map(player => layoutDevCards(player.devCards, width, position));
  // A late opening draw leaves room beside the cards for both names. If
  // anyone buys early, move all labels above their rows, keeping one scale.
  // Reserve 7rem for the name and 1rem of clearance before the first card.
  const inlineNames = layouts.every(lanes => lanes.every(lane => lane[0].x >= 128));
  const tracks = players.map((player, index) => (
    <DevCardTrack key={player.id} player={player} lanes={layouts[index]} onWatchMoment={onWatchMoment} />
  ));
  return (
    <StatsCard title="Dev cards">
      {hasDraws ? (
        <TooltipProvider delay={200}>
          <div className={styles.devChart} data-inline={inlineNames}>
            {players.length === 2 ? <>{tracks[0]}{ruler}{tracks[1]}</> : <>{ruler}{tracks}</>}
          </div>
        </TooltipProvider>
      ) : <p className="type-caption text-ink-secondary">No development cards bought</p>}
    </StatsCard>
  );
}

function KeyMomentsCard({ players, moments, scores, currentEventIndex, onWatchMoment }) {
  return (
    <StatsCard title="Key moments" className={moments.length > 4 ? styles.longList : ""}>
      {moments.length ? (
        <ul className={styles.momentsList}>
          {moments.map((moment) => {
            const player = players.find(({ id }) => id === moment.playerId);
            const icon = DEV_CARD_SVGS[moment.cardType] ?? AWARDS[moment.kind]?.icon ??
              (moment.kind === "monopoly" ? DEV_CARD_SVGS.monopoly :
                getPieceIcon(moment.pieceType ?? "city", player?.color));
            const actionable = onWatchMoment && Number.isInteger(moment.eventIndex);
            const sample = scores?.[moment.eventIndex]?.scoresByPlayerId;
            const score = players.length === 2 && players.every(({ id }) => Number.isFinite(sample?.[id]))
              ? players.map(({ id }) => sample[id]).join("–") : null;
            const content = (
              <>
                <span className={`type-caption ${styles.turn}`}>T{moment.turn}</span>
                <Image className={styles.momentIcon} src={icon} alt="" width={28} height={28} />
                <span className="type-body-small">
                  {player && moment.description ? (
                    <><strong className={`block ${styles.seatName}`}>{player.name}</strong>
                      {moment.description[0].toUpperCase() + moment.description.slice(1)}</>
                  ) : moment.title}
                </span>
                {actionable && (
                  <span className={`${styles.watch} inline-flex items-center gap-ui-1 type-caption tabular-nums text-ink-primary`}>
                    {score ?? "Watch"} <ChevronRightIcon className="h-4 w-4" aria-hidden="true" />
                  </span>
                )}
              </>
            );
            return (
              <li key={`${moment.kind}-${moment.eventIndex}`}
                style={{ "--settlehex-stats-seat": getSeatInk(player?.color) }}>
                {actionable ? (
                  <button type="button" className={`${styles.moment} settlehex-ui-focus`}
                    aria-current={currentEventIndex === moment.eventIndex ? "step" : undefined}
                    aria-label={`Watch T${moment.turn} · ${moment.title}${score ? " · " + score : ""}`}
                    onClick={() => onWatchMoment(moment.eventIndex)}>{content}</button>
                ) : <div className={styles.moment}>{content}</div>}
              </li>
            );
          })}
        </ul>
      ) : <p className="type-caption text-ink-secondary">No key moments recorded</p>}
    </StatsCard>
  );
}

// Measuring the viewport and updating its scroll fade must not rebuild
// every chart, card tooltip and image in the sheet.
const StatsGrid = memo(function StatsGrid({ stats, scores, currentEventIndex, themeId, onWatchMoment }) {
  return (
    <div className={styles.grid}>
      <PointsByTurnCard players={stats.players} turns={stats.turns} moments={stats.keyMoments} onWatchMoment={onWatchMoment} />
      {stats.keyMoments.length > 0 && <KeyMomentsCard players={stats.players} moments={stats.keyMoments}
        scores={scores} currentEventIndex={currentEventIndex} onWatchMoment={onWatchMoment} />}
      <PointsCard players={stats.players} />
      <MetricComparisonCard title="Sevens & robber" players={stats.players} metrics={ROBBER_METRICS} />
      <DiceCard dice={stats.dice} />
      <MetricComparisonCard title="From dice" players={stats.players} metrics={getResourceMetrics(themeId)} resources />
      <DevCardsCard players={stats.players} turns={stats.turns} onWatchMoment={onWatchMoment} />
    </div>
  );
});

export function MatchStatsSheet({
  finalFocus, open, keepMounted, stats, scores, status, onRetry, onClose, onWatchMoment,
  currentEventIndex, themeId = DEFAULT_THEME_ID,
}) {
  const scrollTop = useRef(0);
  const [viewport, setViewport] = useState(null);
  const [canScroll, setCanScroll] = useState(true);
  const ready = status === "ready" && Boolean(stats);
  const closeButton = useRef(null);
  const { caption: result } = getMatchResult({
    scoreboard: stats?.players.map((player) => ({
      id: player.id,
      name: player.name,
      vp: player.score,
      isWinner: String(player.id) === String(stats.winnerId),
    })),
    reason: stats?.finishReason,
  });
  const score = result.match(/\d+(?:–\d+)+$/)?.[0];
  const header = ["Match stats", MODE_LABELS[stats?.mode], formatEndDate(stats?.endedAt),
    stats && `${stats.turns} turns`, stats?.durationMs != null && formatDuration(stats.durationMs),
  ].filter(Boolean).join(" · ");

  // Base UI mounts the portal after the sheet opens. Restore only when the
  // actual scroll region exists, even when the archive arrives later.
  useLayoutEffect(() => {
    if (!ready || !open || !viewport) return;
    viewport.scrollTop = scrollTop.current;
    const updateFade = () => {
      setCanScroll(viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight > 2);
    };
    const rememberScroll = () => {
      scrollTop.current = viewport.scrollTop;
      updateFade();
    };
    updateFade();
    viewport.addEventListener("scroll", rememberScroll, { passive: true });
    const grid = viewport.firstElementChild;
    const stopObservingViewport = observeElementSize(viewport, "height", updateFade);
    const stopObservingGrid = grid ? observeElementSize(grid, "height", updateFade) : null;

    return () => {
      viewport.removeEventListener("scroll", rememberScroll);
      stopObservingViewport();
      stopObservingGrid?.();
    };
  }, [open, ready, stats, viewport]);

  return (
    <Dialog open={open} keepMounted={keepMounted} initialFocus={closeButton} finalFocus={finalFocus} onOpenChange={(nextOpen) => { if (!nextOpen) onClose?.(); }}
      title="Match stats" titleClassName="sr-only" maxWidthClassName=""
      className={`match-stats-sheet ${styles.sheet}`} bodyClassName={`!mt-0 ${styles.sheetBody}`}>
      <header className={styles.header}>
        <div className={styles.heading}>
          {ready && <p className={`type-caption ${styles.eyebrow}`}>{header}</p>}
          <h2 className={`type-page ${styles.headline}`}>{!ready ? "Match stats" : score
            ? <>{result.slice(0, -score.length)}<span className="whitespace-nowrap">{score}</span></> : result}</h2>
        </div>
        <IconButton ref={closeButton} className={styles.close} aria-label="Close match stats" onClick={onClose}>
          <XMarkIcon aria-hidden="true" />
        </IconButton>
      </header>
      {ready ? (
        <div className={styles.scrollFrame} data-can-scroll={canScroll}>
          <div ref={setViewport} className={`${styles.scroller} settlehex-ui-focus`}
            role="region" aria-label="Match statistics" tabIndex={0}>
            <StatsGrid stats={stats} scores={scores} currentEventIndex={currentEventIndex}
              themeId={themeId} onWatchMoment={onWatchMoment} />
          </div>
        </div>
      ) : (
        <div className={`type-body-small ${styles.state}`}>
          {status === "error" || status === "ready" ? (
            <>
              <p role="alert">Match stats couldn’t be loaded.</p>
              {onRetry && <Button variant="secondary" size="sm" onClick={onRetry}>Retry</Button>}
            </>
          ) : (
            <p role="status" className="inline-flex items-center gap-ui-2">
              <span aria-hidden="true" className="settlehex-ui-spinner" />
              Loading match stats…
            </p>
          )}
        </div>
      )}
    </Dialog>
  );
}
