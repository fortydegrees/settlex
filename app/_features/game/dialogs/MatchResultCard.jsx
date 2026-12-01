import Image from "next/image";
import { useRef } from "react";
import { XMarkIcon } from "@heroicons/react/24/outline";
import { Button } from "../../../ui/Button";
import { Dialog } from "../../../ui/Dialog";
import { DisplayText } from "../../../ui/DisplayText";
import { IconButton } from "../../../ui/IconButton";
import { getPieceSvgPath } from "../../theme/pieceAssets";
import { getPlayerColorOption } from "../../theme/playerColors";
import { getPointBreakdown } from "../../../../lib/replays/getPointBreakdown";
import { ResultAvatar } from "./MatchResultPill";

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
  collapseToPill,
  onOpenChangeComplete,
}) {
  const statsButton = useRef(null);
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
      title={
        <DisplayText as="span" variant="celebration" className="result-title text-ink-primary">
          {title}
        </DisplayText>
      }
      titleClassName=""
      maxWidthClassName="max-w-[37.5rem]"
      bodyClassName="!mt-0"
      className={`match-result-card ${collapseToPill ? "result-to-pill" : ""}`}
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
                  className="result-name break-words type-section"
                  style={{
                    "--settlehex-result-seat":
                      color.id === "white" ? "var(--settlehex-ui-text-secondary)" : color.nameHex,
                  }}
                >
                  {row.name}
                </div>
                {row.seatLabel && (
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
        className="result-lobby settlehex-ui-focus type-action-small"
        onClick={actions.lobby}
        disabled={pending}
      >
        {pending ? "Returning…" : "Back to lobby"}
      </button>
    </Dialog>
  );
}
