import Image from "next/image";
import { useRef } from "react";
import { XMarkIcon } from "@heroicons/react/24/outline";
import { Button } from "../../../ui/Button";
import { Dialog } from "../../../ui/Dialog";
import { IconButton } from "../../../ui/IconButton";
import { PlayerAvatarEmoji } from "../../account/PlayerAvatarEmoji";
import { getPieceSvgPath } from "../../theme/pieceAssets";
import { getPlayerColorOption } from "../../theme/playerColors";
import { getPointBreakdown } from "../../../../lib/replays/getPointBreakdown";

export function ResultAvatar({ row }) {
  const { gradient } = getPlayerColorOption(row.color);
  return (
    <span aria-hidden="true" className={`result-avatar bg-gradient-to-t ${gradient}`}>
      <PlayerAvatarEmoji emoji={row.emoji || "🤠"} />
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

export function MatchResultCard({
  open,
  title,
  reason,
  rows,
  core,
  actions,
  pending,
  children,
  finalFocus,
  onOpenChangeComplete,
}) {
  const statsButton = useRef(null);
  const winner = rows.find(row => row.isWinner);
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) actions.close();
      }}
      onOpenChangeComplete={onOpenChangeComplete}
      dismissible={!pending}
      initialFocus={statsButton}
      finalFocus={finalFocus}
      title={<>
        {winner && <span className="result-winner-portrait" aria-hidden="true">
          <ResultAvatar row={winner} />
          <span className="result-trophy">🏆</span>
        </span>}
        {title}
      </>}
      titleClassName="result-title type-title text-ink-primary"
      maxWidthClassName="max-w-[37.5rem]"
      bodyClassName="mt-ui-6"
      className="match-result-card"
    >
      <IconButton
        className="result-close"
        aria-label="Close result"
        onClick={actions.close}
        disabled={pending}
      >
        <XMarkIcon />
      </IconButton>
      {reason && <p className="result-reason type-body-small text-ink-secondary">{reason}</p>}
      <ol className="result-standings">
        {rows.map((row) => {
          const color = getPlayerColorOption(row.color);
          const points = !reason && (row.points || (core && getPointBreakdown(core, row.id)));
          return (
            <li
              key={row.id}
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
                  {row.name}
                </div>
                {row.rating != null || row.ratingPending ? (
                  <div className="result-rating type-caption text-ink-secondary">
                    {row.rating != null && (
                      <span>
                        <span className="sr-only">{row.seatLabel === "You" ? "Your duel rating " : "Duel rating "}</span>
                        {row.rating}
                        {row.ratingProvisional && <span className="sr-only"> (provisional)</span>}
                      </span>
                    )}
                    <ResultRatingChange change={row.ratingChange} pending={row.ratingPending} />
                  </div>
                ) : row.seatLabel && (
                  <div className="type-caption text-ink-secondary">{row.seatLabel}</div>
                )}
              </div>
              {points && (
                <div className="result-points">
                  {pointSources
                    .filter(([id]) => points[id] > 0)
                    .map(([id, label, asset]) => (
                      <span key={id} title={label} className="result-source type-action-small">
                        <Image src={asset(color.id)} alt={label} width={23} height={23} />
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
      <Button
        ref={statsButton}
        size="lg"
        className="w-full"
        onClick={actions.viewPostgame}
        disabled={pending}
      >
        Match stats
      </Button>
      <button
        className="result-lobby settlehex-ui-focus settlehex-ui-link type-action-small"
        onClick={actions.lobby}
        disabled={pending}
        aria-busy={pending || undefined}
      >
        {/* Same label stack as Button's pending state: width stays put. */}
        <span className="settlehex-ui-button-labels" data-pending={pending ? "true" : undefined}>
          <span className="settlehex-ui-button-label inline-flex items-center justify-center" aria-hidden={pending || undefined}>
            Back to lobby
          </span>
          <span className="settlehex-ui-button-pending inline-flex items-center justify-center gap-ui-2" aria-hidden={!pending || undefined}>
            <span aria-hidden="true" className="settlehex-ui-spinner" />
            Returning…
          </span>
        </span>
      </button>
    </Dialog>
  );
}
