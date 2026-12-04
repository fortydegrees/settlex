import Image from "next/image";
import { useRef } from "react";
import { ArrowLeftIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { Button } from "../../../ui/Button";
import { Dialog } from "../../../ui/Dialog";
import { IconButton } from "../../../ui/IconButton";
import { SegmentedControl } from "../../../ui/SegmentedControl";
import { MatchStatsSheet } from "./MatchStatsSheet";
import statsStyles from "./MatchStatsSheet.module.css";
import { getPieceSvgPath } from "../../theme/pieceAssets";
import { getPlayerColorOption } from "../../theme/playerColors";
import { getPointBreakdown } from "../../../../lib/replays/getPointBreakdown";

export function ResultAvatar({ row }) {
  const { gradient } = getPlayerColorOption(row.color);
  return (
    <span aria-hidden="true" className={`result-avatar bg-gradient-to-t ${gradient}`}>
      {row.emoji || "🤠"}
    </span>
  );
}

function ResultRatingChange({ change, pending }) {
  if (pending) {
    return (
      <span className="result-rating-change type-action-small" role="status">
        <span aria-hidden="true">…</span>
        <span className="sr-only">Rating updating</span>
      </span>
    );
  }
  if (change == null) return null;
  const direction = change > 0 ? "up" : change < 0 ? "down" : undefined;
  const value = (change > 0 ? "+" : change < 0 ? "−" : "") + Math.abs(change);
  const description = direction ? `Rating ${direction} ${Math.abs(change)}` : "Rating unchanged";
  return (
    <span className="result-rating-change type-action-small" data-direction={direction}>
      <span aria-hidden="true">{value}</span>
      <span className="sr-only">{description}</span>
    </span>
  );
}

const pointSources = [
  ["settlements", "Settlements", (color) => getPieceSvgPath("settlement", color)],
  ["cities", "Cities", (color) => getPieceSvgPath("city", color)],
  ["longestRoad", "Longest Road", () => "/svgs/icon_longest_road.svg"],
  ["largestArmy", "Largest Army", () => "/svgs/icon_largest_army.svg"],
  ["victoryCards", "Victory point cards", () => "/svgs/cards/development/victory_point.svg"],
];

const postgameViews = [
  { value: "overview", label: "Overview" },
  { value: "stats", label: "Stats" },
];

export function MatchResultCard({
  open,
  title,
  reason,
  rows,
  core,
  actions,
  pending,
  view = "overview",
  matchStats,
  onShowStats,
  onShowOverview,
  isReplay,
  canWatchReplay,
  replayStatus,
  children,
  finalFocus,
  onOpenChangeComplete,
}) {
  const closeButton = useRef(null);
  const showStats = view === "stats";
  const winner = rows.find(row => row.isWinner);
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) actions.close();
      }}
      onOpenChangeComplete={onOpenChangeComplete}
      dismissible={!pending}
      initialFocus={closeButton}
      finalFocus={finalFocus}
      title={showStats ? "Match stats" : title}
      titleClassName="sr-only"
      maxWidthClassName={showStats ? "" : "max-w-[37.5rem]"}
      bodyClassName={showStats ? `!mt-0 ${statsStyles.sheetBody}` : "!mt-0"}
      className={showStats ? statsStyles.sheet : "match-result-card"}
    >
      <div className={`postgame-nav ${showStats ? statsStyles.navigation : ""}`}>
        <div className="postgame-nav-views">
          {onShowStats && <SegmentedControl
            label="Postgame view"
            density="compact"
            value={view}
            onValueChange={(next) => {
              if (next === view) return;
              if (next === "stats") onShowStats();
              else onShowOverview?.();
            }}
            options={postgameViews}
            disabled={pending}
          />}
        </div>
        {isReplay ? (
          <Button
            ref={closeButton}
            variant="ghost"
            size="sm"
            className="postgame-nav-dismiss postgame-nav-replay whitespace-nowrap"
            onClick={actions.close}
            disabled={pending}
          >
            <ArrowLeftIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
            Back to replay
          </Button>
        ) : (
          <IconButton
            ref={closeButton}
            className={`postgame-nav-dismiss postgame-nav-close ${showStats ? statsStyles.close : ""}`}
            aria-label={showStats ? "Close match stats" : "Close result"}
            onClick={actions.close}
            disabled={pending}
          >
            <XMarkIcon aria-hidden="true" />
          </IconButton>
        )}
      </div>
      {showStats ? <MatchStatsSheet {...matchStats} embedded open={open} /> : <>
        <h2 className="result-title type-title text-ink-primary" aria-hidden="true">
          {winner && <span className="result-winner-portrait" aria-hidden="true">
            <ResultAvatar row={winner} />
            <span className="result-trophy">🏆</span>
          </span>}
          {title}
        </h2>
        {reason && <p className="result-reason type-body-small text-ink-secondary">{reason}</p>}
        <ol className="result-standings mt-ui-5">
          {rows.map((row) => {
            const color = getPlayerColorOption(row.color);
            const points = !reason && (row.points || (core && getPointBreakdown(core, row.id)));
            return (
              <li
                key={row.id}
                data-rating={row.ratingChange != null || row.ratingPending ? "" : undefined}
                className={`result-standing ${row.isWinner ? "settlehex-ui-winner" : "settlehex-ui-inset"}`}
              >
                <ResultAvatar row={row} />
                <div className="min-w-0 flex-1">
                  <div
                    className="result-name type-section"
                    style={{
                      "--settlehex-result-seat":
                        color.id === "white" ? "var(--settlehex-ui-text-secondary)" : color.nameHex,
                    }}
                  >
                    <span className="result-player-name">{row.name}{row.isViewer && <span className="sr-only"> (you)</span>}</span>
                    <ResultRatingChange change={row.ratingChange} pending={row.ratingPending} />
                  </div>
                  {row.seatLabel && (
                    <div className="result-seat-label type-caption text-ink-secondary">{row.seatLabel}</div>
                  )}
                </div>
                {points && (
                  <div className="result-points">
                    {pointSources
                      .filter(([id]) => points[id] > 0)
                      .map(([id, label, asset]) => (
                        <span key={id} title={label} className="result-source type-action-small">
                          <Image src={asset(color.id)} alt={label} width={23} height={23} className="max-w-none" />
                          {points[id]}
                        </span>
                      ))}
                  </div>
                )}
                <strong className="result-score type-title" aria-label={`${row.vp} victory points`}>
                  {row.vp}
                </strong>
              </li>
            );
          })}
        </ol>
        {children}
        {canWatchReplay && (
          <Button size="lg" className="w-full" onClick={actions.watchReplay} disabled={pending}>
            {replayStatus === "error" ? "Retry replay" : "Watch replay"}
          </Button>
        )}
        <button
          className="result-lobby settlehex-ui-focus settlehex-ui-link type-action-small"
          onClick={actions.lobby}
          disabled={pending}
          aria-busy={pending || undefined}
        >
          {/* Same label stack as Button's pending state: width stays put. */}
          <span className="settlehex-ui-button-labels" data-pending={pending ? "true" : undefined}>
            <span className="settlehex-ui-button-label inline-flex items-center justify-center" aria-hidden={pending || undefined}>
              Lobbies
            </span>
            <span className="settlehex-ui-button-pending inline-flex items-center justify-center gap-ui-2" aria-hidden={!pending || undefined}>
              <span aria-hidden="true" className="settlehex-ui-spinner" />
              Returning…
            </span>
          </span>
        </button>
      </>}
    </Dialog>
  );
}
