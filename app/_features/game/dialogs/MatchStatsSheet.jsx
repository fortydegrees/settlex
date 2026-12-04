"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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
import { deriveMatchStats } from "../../../../lib/replays/deriveMatchStats";
import { getMatchResult } from "../model/matchResult";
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
const SCORE_DASHES = ["2 4", "12 4 3 4", "9 3 2 3", "1 3"];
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
  if (id === "royal") return "7 5";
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
  const step = 10 ** Math.floor(Math.log10(turns));
  const interval = turns < 10 ? turns - 1 : turns / step < 2 ? step / 2 : step;
  const ticks = [1];
  for (let turn = interval; turn <= turns; turn += interval) {
    if (turn > 1) ticks.push(turn);
  }
  return ticks;
}

function StatsCard({ title, aside, className = "", children }) {
  return (
    <section aria-label={title} className={`${styles.card} ${className}`} data-stats-card>
      <header className={styles.cardHeader}>
        <h3 className="type-action">{title}</h3>
        {aside}
      </header>
      {children}
    </section>
  );
}

function MatchFigures({ stats, onWatchMoment }) {
  const decisive = stats.decisiveMoment;
  const decisiveBody = decisive && (
    <>
      <span className={`type-title ${styles.figureValue}`}>T{decisive.turn}</span>
      <span className={`type-caption ${styles.figureLabel}`}>{decisive.description ?? decisive.title}</span>
    </>
  );

  return (
    <section className={styles.figures} aria-label="Match overview">
      <div className={styles.figure}>
        <span className={`type-title ${styles.figureValue}`}>{showValue(stats.turns)}</span>
        <span className={`type-caption ${styles.figureLabel}`}>turns</span>
      </div>
      <div className={styles.figure}>
        <span className={`type-title ${styles.figureValue}`}>{formatDuration(stats.durationMs)}</span>
        <span className={`type-caption ${styles.figureLabel}`}>elapsed</span>
      </div>
      <div className={styles.figure}>
        <span className={`type-caption ${styles.figureLabel}`}>Cards from dice</span>
        <ul className={styles.figuresTotals}>
          {stats.players.map((player) => (
            <li key={player.id}>
              <span className="type-chart-tick">{player.name}</span>
              <span className="type-action">{showValue(player.fromDiceTotal)}</span>
            </li>
          ))}
        </ul>
      </div>
      {decisive && onWatchMoment && Number.isInteger(decisive.eventIndex) ? (
        <button
          type="button"
          className={`${styles.figure} ${styles.figureButton} settlehex-ui-focus`}
          onClick={() => onWatchMoment(decisive.eventIndex)}
          aria-label={`Watch decisive moment, turn ${decisive.turn}: ${decisive.title}`}
        >
          {decisiveBody}
          <ChevronRightIcon aria-hidden="true" />
        </button>
      ) : (
        <div className={styles.figure}>{decisiveBody ?? (
          <>
            <span className={`type-title ${styles.figureValue}`}>—</span>
            <span className={`type-caption ${styles.figureLabel}`}>decisive turn</span>
          </>
        )}</div>
      )}
    </section>
  );
}

function PointsCard({ players }) {
  const totals = players.map((player) =>
    POINT_SOURCES.reduce((sum, source) => sum + (player.points[source.key] ?? 0), 0)
  );
  const scale = Math.max(1, ...players.map((player) => player.score ?? 0), ...totals);

  return (
    <StatsCard title="Points" className={pointsStyles.pointsCard}>
      <ul className={pointsStyles.scoreRows}>
        {players.map((player, playerIndex) => {
          const sources = POINT_SOURCES.filter(({ key }) => player.points[key] > 0);
          return (
            <li key={player.id} data-seat={normalizePlayerColorId(player.color)}
              style={{ "--settlehex-stats-seat": getSeatInk(player.color), "--score-width": `${totals[playerIndex] * 100 / scale}%` }}>
              <p className={`type-action-small ${styles.seatName}`}>{player.name} · {showValue(player.score)}</p>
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
                      const title = `${source.label}: ${value}`;
                      return (
                        <span key={source.key} className={`type-action-small ${pointsStyles.scoreSegment}`}
                          data-tone={source.tone} title={title} style={{ "--source-points": value }}
                        >
                          <Image src={source.icon ?? getPieceIcon(source.piece, player.color)} alt="" width={18} height={18} />
                          <span aria-hidden="true" style={source.tone === "award" ? { color: "var(--settlehex-stats-bright-ink)" } : undefined}>{value}</span>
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

function PointsByTurnCard({ players, turns, moments }) {
  const maxTurn = Math.max(turns, 1);
  const maxPoints = Math.max(1, ...players.flatMap((player) => [
    player.score ?? 0, ...player.pointsByTurn.map(({ points }) => points),
  ]));
  const scoreScale = Math.max(10, Math.ceil(maxPoints / 5) * 5);
  const x = (turn) => 34 + 514 * Math.min(turn / maxTurn, 1);
  const y = (points) => 167 - 148 * points / scoreScale;
  const yTicks = Array.from({ length: scoreScale / 5 + 1 }, (_, index) => index * 5);
  const awards = moments.filter((moment) => AWARDS[moment.kind]);
  const firstAwardKind = new Set();

  return (
    <StatsCard title="Points by turn" aside={
      <ul className={styles.legend}>
        {players.map((player, index) => (
          <li key={player.id} className="type-chart-tick"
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
            <text key={turn} x={x(turn)} y={185} textAnchor="middle" className="type-chart-tick">T{turn}</text>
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
          {awards.map((moment) => {
            const player = players.find(({ id }) => id === moment.playerId);
            const sample = player?.pointsByTurn.findLast(({ turn }) => turn <= moment.turn);
            if (!sample) return null;
            const showLabel = !firstAwardKind.has(moment.kind);
            firstAwardKind.add(moment.kind);
            const px = x(moment.turn);
            const py = y(sample.points);
            const ink = getSeatInk(player.color);
            return (
              <g key={`${moment.kind}-${moment.eventIndex}`}>
                <circle cx={px} cy={py} r={4.5} stroke={ink} strokeWidth={2}
                  fill="var(--settlehex-stats-card-face)" />
                {showLabel && (
                  <text x={px + (px < 390 ? 8 : -8)} y={py - 9} textAnchor={px < 390 ? "start" : "end"}
                    style={{ "--settlehex-stats-chart-label": ink }}
                    className={`type-chart-tick ${styles.awardLabel}`}>{AWARDS[moment.kind].name}</text>
                )}
              </g>
            );
          })}
        </svg>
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
      {player.name}{resources && <> · {showValue(player.fromDiceTotal)}</>}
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
  const y = (value) => 168 - (144 * value) / scale;

  return (
    <StatsCard title="Dice" aside={<span className={`type-caption ${styles.figureLabel}`}>Dashes: expected</span>}>
      <figure className={styles.diceChart}>
        <svg viewBox="0 0 560 192" aria-hidden="true" className={styles.chart}>
          {[0, scale / 2, scale].map((tick) => (
            <g key={tick}>
              <line x1={26} x2={554} y1={y(tick)} y2={y(tick)} className={styles.gridLine} />
              <text x={20} y={y(tick)} dy=".32em" textAnchor="end" className="type-chart-tick">{tick}</text>
            </g>
          ))}
          {dice.map(({ total, count, expected }) => {
            const left = 30 + (total - 2) * 48;
            return (
              <g key={total}>
                <rect x={left} y={y(count)} width={40} height={168 - y(count)} rx={4} className={styles.diceBar} />
                <line x1={left - 1} x2={left + 41} y1={y(expected)} y2={y(expected)}
                  strokeDasharray="2.5 2" strokeWidth={2} className={styles.expectedMark} />
                <text x={left + 20} y={185} textAnchor="middle" className="type-chart-tick">{total}</text>
              </g>
            );
          })}
        </svg>
        <figcaption className="sr-only">
          {dice.map(({ total, count, expected }) =>
            `${total}: rolled ${count} times, ${expected.toFixed(1)} expected.`
          ).join(" ")}
        </figcaption>
      </figure>
    </StatsCard>
  );
}

function DevCardTrack({ cards, turns, held = false }) {
  const track = useRef(null);
  const [width, setWidth] = useState(0);
  useEffect(() => observeElementSize(track.current, "width", setWidth), []);
  const step = 17;
  const capacity = 1 + Math.floor(width / step);
  const ordered = [...cards].sort((a, b) => a.turn - b.turn);
  const rows = [];
  for (let start = 0; start < ordered.length; start += capacity) {
    const lane = ordered.slice(start, start + capacity);
    let previous = -step;
    rows.push(
      <div key={start} className={styles.devLane}>
        {lane.map((card, index) => {
          const ideal = held ? (width - (lane.length - 1) * step) / 2 + index * step
            : width * (card.turn - 1) / Math.max(turns - 1, 1);
          const lastAllowed = width - (lane.length - 1 - index) * step;
          const left = Math.min(lastAllowed, Math.max(previous + step, ideal));
          previous = left;
          const name = DEV_CARD_TEXT[card.cardType]?.name ?? "Unknown development card";
          const label = `${name}, bought on turn ${card.turn}${held ? ", held" : ""}`;
          return <Tooltip key={card.eventIndex ?? index} label={label} triggerAriaLabel={label}>
            <button type="button" className={`${styles.devFan} settlehex-ui-focus`} style={{ left }}>
              <Image src={DEV_CARD_SVGS[card.cardType] ?? DEV_BACK} width={30} height={42} alt="" />
            </button>
          </Tooltip>;
        })}
      </div>
    );
  }
  return <div className={held ? styles.devHeld : styles.devTimeline}>
    <div ref={track} className={styles.devTrack}>{rows}</div>
  </div>;
}

function DevCardsCard({ players, turns }) {
  const maxTurn = Math.max(turns, 1);
  const hasHeld = players.some((player) => player.devCards.some(({ held }) => held === true));
  const position = (turn) => (Math.min(Math.max(turn, 1), maxTurn) - 1) / Math.max(maxTurn - 1, 1) * 100;
  const ruler = (
    <div className={styles.devRow} aria-hidden="true">
      <div className={styles.devTimeline}>
        <div className={styles.devRuler}>
          {getTurnTicks(maxTurn).map((turn) => (
            <span key={turn} className="type-chart-tick" style={{ left: `${position(turn)}%` }}>T{turn}</span>
          ))}
        </div>
      </div>
      {hasHeld && <span className={`type-chart-tick ${styles.heldLabel}`}>held</span>}
    </div>
  );
  const playerRow = (player) => {
    const heldCards = player.devCards.filter(card => card.held === true);
    const buys = player.devCards.filter(card => card.held !== true);
    return (
      <div key={player.id} className={styles.devRow}
        style={{ "--settlehex-stats-seat": getSeatInk(player.color) }}>
        <span className={`type-caption ${styles.seatName}`}>{player.name}</span>
        <DevCardTrack cards={buys} turns={maxTurn} />
        {hasHeld && (heldCards.length > 0
          ? <DevCardTrack cards={heldCards} turns={maxTurn} held />
          : <div />)}
      </div>
    );
  };

  return (
    <StatsCard title="Dev cards">
      {players.some((player) => player.devCards.length > 0) ? (
        <TooltipProvider delay={200}><div className={styles.devChart} data-held={hasHeld} style={{ "--held-width": `${2 + Math.max(...players.map(p => p.devCards.filter(c => c.held === true).length)) * 1.05}rem` }}>
          {players.length === 2 ? (
            <>{playerRow(players[0])}{ruler}{playerRow(players[1])}</>
          ) : (
            <>{ruler}{players.map(playerRow)}</>
          )}
        </div></TooltipProvider>
      ) : <p className="type-caption text-ink-secondary">No development cards bought</p>}
    </StatsCard>
  );
}

function KeyMomentsCard({ players, moments, onWatchMoment }) {
  return (
    <StatsCard title="Key moments" className={styles.keyMoments}>
      {moments.length ? (
        <ul className={styles.momentsList}>
          {moments.map((moment) => {
            const player = players.find(({ id }) => id === moment.playerId);
            const icon = DEV_CARD_SVGS[moment.cardType] ?? AWARDS[moment.kind]?.icon ??
              (moment.kind === "monopoly" ? DEV_CARD_SVGS.monopoly :
                getPieceIcon(moment.pieceType ?? "city", player?.color));
            const actionable = onWatchMoment && Number.isInteger(moment.eventIndex);
            const content = (
              <>
                <span className={`type-caption ${styles.turn}`}>T{moment.turn}</span>
                <Image className={styles.momentIcon} src={icon} alt="" width={28} height={28} />
                <span className="type-body-small">
                  {player && moment.description ? (
                    <><strong className={styles.seatName}>{player.name}</strong> {moment.description}</>
                  ) : moment.title}
                </span>
                {actionable && (
                  <span className={`${styles.watch} inline-flex items-center type-chart-tick text-ink-secondary`}>
                    Watch T{moment.turn} <ChevronRightIcon className="size-3" aria-hidden="true" />
                  </span>
                )}
              </>
            );
            return (
              <li key={`${moment.kind}-${moment.eventIndex}`}
                style={{ "--settlehex-stats-seat": getSeatInk(player?.color) }}>
                {actionable ? (
                  <button type="button" className={`${styles.moment} settlehex-ui-focus`}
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

export function MatchStatsSheet({
  embedded = false, finalFocus, open, stats: suppliedStats, replay, frames, timeline,
  status = "unavailable", onRetry, onClose, onWatchMoment, themeId = DEFAULT_THEME_ID,
}) {
  const stats = useMemo(() => {
    if (suppliedStats) return suppliedStats;
    if (status !== "ready" || !replay || replay.isComplete === false || !frames?.at(-1)?.state?.G?.core) return null;
    return deriveMatchStats({ match: replay.match, participants: replay.participants, frames, timeline });
  }, [suppliedStats, status, replay, frames, timeline]);
  const scrollRef = useRef(null);
  const [canScroll, setCanScroll] = useState(true);
  const ready = status === "ready" && Boolean(stats);
  const { caption: result } = getMatchResult({
    scoreboard: stats?.players.map((player) => ({
      id: player.id,
      name: player.name,
      vp: player.score,
      isWinner: String(player.id) === String(stats.winnerId),
    })),
    reason: stats?.finishReason,
  });
  const header = ["Match stats", MODE_LABELS[stats?.mode], formatEndDate(stats?.endedAt)].filter(Boolean).join(" · ");

  useEffect(() => {
    if (!ready || !open) return;
    const viewport = scrollRef.current;
    if (!viewport) return;
    const updateFade = () => {
      setCanScroll(viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight > 2);
    };
    updateFade();
    viewport.addEventListener("scroll", updateFade, { passive: true });
    const grid = viewport.firstElementChild;
    const stopObservingViewport = observeElementSize(viewport, "height", updateFade);
    const stopObservingGrid = grid ? observeElementSize(grid, "height", updateFade) : null;

    const cards = viewport.querySelectorAll("[data-stats-card]");
    const reveal = typeof IntersectionObserver === "function" ? new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.dataset.revealed = "true";
        reveal.unobserve(entry.target);
      }
    }, { root: viewport, threshold: 0.1 }) : null;
    cards.forEach((card) => {
      if (!card.dataset.revealed) reveal?.observe(card);
    });
    return () => {
      viewport.removeEventListener("scroll", updateFade);
      stopObservingViewport();
      stopObservingGrid?.();
      reveal?.disconnect();
    };
  }, [open, ready, stats]);

  const content = (
    <>
      <header className={styles.header}>
        <div className="min-w-0">
          {ready && <p className={`type-caption ${styles.eyebrow}`}>{header}</p>}
          <h2 className={`type-page ${styles.headline}`}>{ready ? result : "Match stats"}</h2>
        </div>
        {!embedded && <IconButton className={styles.close} aria-label="Close match stats" onClick={onClose}>
          <XMarkIcon aria-hidden="true" />
        </IconButton>}
      </header>
      {ready ? (
        <div className={styles.scrollFrame} data-can-scroll={canScroll}>
          <div ref={scrollRef} className={`${styles.scroller} settlehex-ui-focus`}
            role="region" aria-label="Match statistics" tabIndex={0}>
            <div className={styles.grid}>
              <MatchFigures stats={stats} onWatchMoment={onWatchMoment} />
              <PointsCard players={stats.players} />
              <PointsByTurnCard players={stats.players} turns={stats.turns} moments={stats.keyMoments} />
              <MetricComparisonCard title="Sevens & robber" players={stats.players} metrics={ROBBER_METRICS} />
              <DiceCard dice={stats.dice} />
              <MetricComparisonCard title="From dice" players={stats.players} metrics={getResourceMetrics(themeId)} resources />
              <DevCardsCard players={stats.players} turns={stats.turns} />
              <KeyMomentsCard players={stats.players} moments={stats.keyMoments} onWatchMoment={onWatchMoment} />
            </div>
          </div>
        </div>
      ) : (
        <div className={`type-body-small ${styles.state}`}>
          {status === "loading" ? (
            <p role="status" className="inline-flex items-center gap-ui-2">
              <span aria-hidden="true" className="settlehex-ui-spinner" />
              Loading match stats…
            </p>
          ) : status === "error" ? (
            <>
              <p role="alert">Match stats couldn’t be loaded.</p>
              {onRetry && <Button variant="secondary" size="sm" onClick={onRetry}>Retry</Button>}
            </>
          ) : <p>Detailed stats are unavailable for this match.</p>}
        </div>
      )}
    </>
  );
  if (embedded) return content;

  return (
    <Dialog open={open} finalFocus={finalFocus} onOpenChange={(nextOpen) => { if (!nextOpen) onClose?.(); }}
      title="Match stats" titleClassName="sr-only" maxWidthClassName=""
      className={styles.sheet} bodyClassName={`!mt-0 ${styles.sheetBody}`}>
      {content}
    </Dialog>
  );
}
