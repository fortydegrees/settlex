import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ForwardIcon } from "@heroicons/react/24/outline";
import { useLiveTurnTimer } from "./LiveTurnTimer";
import { STATUS_TYPES } from "../model/gameStatus";
import { usePressSound } from "../../../ui/pressSounds";
import { Presence } from "../../../ui/Presence";
import "./TurnControlCluster.css";

const joinClassNames = (...parts) => parts.filter(Boolean).join(" ");

function TurnTimerSegment({
  timerSnapshot,
  statusType,
  statusKind,
}) {
  const { timerText, isLowTimerAlertActive } = useLiveTurnTimer({
    timerSnapshot,
    enabled: true,
    statusType,
    statusKind,
  });
  const showLowTimer = Boolean(timerText) && isLowTimerAlertActive;
  const showDiscardTimer = statusType === STATUS_TYPES.DISCARDING;

  return (
    <div
      className={joinClassNames(
        "turn-control-strip__timer flex min-w-[4.9rem] items-center justify-center px-ui-3 type-hud-timer-desktop tabular-nums",
          (showLowTimer || showDiscardTimer) && "turn-control-strip__timer--low",
          showLowTimer && "turn-control-timer-low-pulse"
      )}
      role={showDiscardTimer ? "timer" : undefined}
      aria-label={showDiscardTimer ? "Discard countdown" : undefined}
      data-low-timer={showLowTimer ? "true" : "false"}
    >
      {timerText}
    </div>
  );
}

// The dice rest with whoever's turn it is: home in this cluster on your turn,
// beside the opponent's seat on theirs. One element travels between the two by
// transform, so the hand-off reads as a single move and the button keeps its
// place for hit testing. See turnIndicator.js getDiceSeat.
export const DICE_TRAVEL_MS = 560;
export const HANDOVER_TAG_MS = 1100;
const OPPONENT_DICE_ANCHOR = '[data-turn-dice-anchor="opponent"]';
const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

function measureDiceOffset(slot) {
  if (!slot || typeof document === "undefined") return null;
  const anchor = document.querySelector(OPPONENT_DICE_ANCHOR);
  if (!anchor) return null;
  const from = slot.getBoundingClientRect();
  const to = anchor.getBoundingClientRect();
  if (!from.width || !to.width) return null;
  return {
    x: Math.round(to.left + to.width / 2 - (from.left + from.width / 2)),
    y: Math.round(to.top + to.height / 2 - (from.top + from.height / 2)),
  };
}

function useDiceTravel({ seat, snap }) {
  const slotRef = useRef(null);
  const previousSeat = useRef(seat);
  const [offset, setOffset] = useState(null);
  const [travelling, setTravelling] = useState(false);
  const [ready, setReady] = useState(false);
  const [showHandoverTag, setShowHandoverTag] = useState(false);
  const away = seat === "opponent";

  useIsomorphicLayoutEffect(() => {
    if (!away) {
      setOffset(null);
      return undefined;
    }
    const update = () => setOffset(measureDiceOffset(slotRef.current));
    update();
    // The opponent seat can still be settling (Presence, layout) on the frame
    // the turn changes hands; measure again once it has.
    const frame = window.requestAnimationFrame(update);
    const settle = window.setTimeout(update, 320);
    window.addEventListener("resize", update);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(settle);
      window.removeEventListener("resize", update);
    };
  }, [away]);

  // The first placement snaps; only later hand-offs travel.
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setReady(true));
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    const from = previousSeat.current;
    previousSeat.current = seat;
    if (from === seat || !ready || snap) return undefined;
    setTravelling(true);
    const landed = window.setTimeout(() => setTravelling(false), DICE_TRAVEL_MS + 60);
    let tagOff;
    if (from === "opponent" && seat === "self") {
      setShowHandoverTag(true);
      tagOff = window.setTimeout(() => setShowHandoverTag(false), DICE_TRAVEL_MS + HANDOVER_TAG_MS);
    }
    return () => {
      window.clearTimeout(landed);
      if (tagOff) window.clearTimeout(tagOff);
    };
  }, [seat, ready, snap]);

  const placed = away && offset;
  return {
    slotRef,
    showHandoverTag,
    travel: {
      "data-dice-seat": placed ? "opponent" : "self",
      "data-dice-travel": snap || !ready ? "snap" : travelling ? "moving" : "rest",
      style: {
        "--dice-dx": `${placed ? offset.x : 0}px`,
        "--dice-dy": `${placed ? offset.y : 0}px`,
      },
    },
  };
}

function DiceTravel({ travel, tone, children }) {
  return (
    <span className="turn-control-cluster__dice-travel-x" {...travel}>
      <span className="turn-control-cluster__dice-travel-y">
        <span
          className="turn-control-cluster__dice-content flex items-center justify-center gap-ui-6"
          data-dice-tone={tone}
        >
          {children}
        </span>
      </span>
    </span>
  );
}

export function TurnControlCluster({
  mode = "inactive",
  statusText = null,
  statusLines = null,
  timerSnapshot = null,
  showTimer = false,
  timerStatusType,
  timerStatusKind,
  rollContent = null,
  diceSeat = "self",
  diceTone = null,
  onRoll,
  onEndTurn,
}) {
  const isRoll = mode === "roll";
  const isEndTurn = mode === "endTurn";
  // Replays show the roll and status as information only: no turn commands.
  const isReplay = mode === "replay";
  const showDice = Boolean(rollContent) && diceSeat !== "hidden";
  // Bright when they can be rolled or show this turn's roll; faded when they
  // still show last turn's faces.
  const tone = diceTone ?? (isRoll ? "live" : "stale");
  const { slotRef, showHandoverTag, travel } = useDiceTravel({
    seat: diceSeat === "opponent" ? "opponent" : "self",
    snap: isReplay,
  });

  const endTurnPressSound = usePressSound("low-thumps", { enabled: isEndTurn });
  const buttonClassName = joinClassNames(
    "turn-control-cluster__button turn-control-cluster__button-core flex h-full w-full items-center justify-center rounded-panel border-0",
    // Heavy weight: the shared homepage press, with a keyboard-only ring.
    isEndTurn
      ? "turn-control-cluster__button-core--end-turn settlehex-ui-heavy settlehex-ui-focus"
      : "turn-control-cluster__button-core--standby cursor-not-allowed disabled:opacity-100"
  );

  return (
    <div
      className="pointer-events-auto flex flex-col items-end gap-ui-4"
      data-turn-control-mode={mode}
      data-allow-interaction="true"
    >
      <TurnStatusStrip
        mode={mode}
        statusText={statusText}
        statusLines={statusLines}
        timerSnapshot={timerSnapshot}
        showTimer={showTimer}
        timerStatusType={timerStatusType}
        timerStatusKind={timerStatusKind}
      />
      <div className="turn-control-cluster__control-row flex items-center justify-end gap-ui-5">
        {showDice ? (
          <div
            ref={slotRef}
            className="turn-control-cluster__dice-slot relative"
            style={statusLines?.owner?.colourHex ? { "--turn-owner-colour": statusLines.owner.colourHex } : undefined}
          >
            <Presence show={showHandoverTag} className="turn-control-cluster__handover-tag-slot">
              <span className="turn-control-cluster__handover-tag type-hud-presence" role="status">
                Your turn
              </span>
            </Presence>
            {isReplay ? (
              <div
                role="group"
                aria-label="Dice roll"
                className="turn-control-cluster__dice flex h-[5.35rem] min-w-[9.4rem] items-center justify-center rounded-panel px-ui-4 py-ui-2"
              >
                <DiceTravel travel={travel} tone="stale">{rollContent}</DiceTravel>
              </div>
            ) : (
              <button
                type="button"
                aria-label={isRoll ? "Roll dice" : "Dice result"}
                disabled={!isRoll}
                onClick={isRoll ? onRoll : undefined}
                className={joinClassNames(
                  "turn-control-cluster__dice settlehex-ui-focus flex h-[5.35rem] min-w-[9.4rem] items-center justify-center rounded-panel border-0 px-ui-4 py-ui-2 disabled:cursor-default disabled:opacity-100",
                  isRoll && "turn-control-cluster__dice--rollable"
                )}
              >
                <DiceTravel travel={travel} tone={tone}>{rollContent}</DiceTravel>
              </button>
            )}
          </div>
        ) : null}
        {isReplay ? null : <div className="turn-control-cluster__button-rail relative flex h-[5.35rem] w-[5.35rem] items-center justify-center">
          <div
            className="turn-control-cluster__button-shell flex h-[5.35rem] w-[5.35rem] items-center justify-center rounded-panel"
            data-active={isEndTurn ? "true" : "false"}
          >
            <button
              type="button"
              aria-label={isEndTurn ? "End turn" : "End turn unavailable"}
              disabled={!isEndTurn}
              onClick={isEndTurn ? onEndTurn : undefined}
              {...endTurnPressSound}
              className={buttonClassName}
            >
              <ForwardIcon className="turn-control-cluster__button-icon h-9 w-9 stroke-[1.45]" />
            </button>
          </div>
        </div>}
      </div>
    </div>
  );
}

function TurnStatusLines({ lines, align }) {
  const { owner, step } = lines;
  return (
    <div
      className={joinClassNames(
        "turn-control-strip__status turn-control-strip__lines flex min-w-0 flex-1 flex-col justify-center px-ui-4 py-ui-2",
        align === "center" ? "items-center text-center" : "items-start text-left"
      )}
      data-turn-owner={owner.isViewer ? "viewer" : "other"}
      style={owner.colourHex ? { "--turn-owner-colour": owner.colourHex } : undefined}
    >
      <span className="turn-control-strip__owner flex min-w-0 max-w-full items-center gap-ui-1 type-hud-presence">
        <span className="turn-control-strip__owner-dot" aria-hidden="true" />
        <span className="truncate">{owner.text}</span>
      </span>
      {step?.text ? (
        <span
          className="turn-control-strip__step min-w-0 max-w-full truncate type-hud-status-desktop"
          data-step-tone={step.tone}
        >
          {step.text}
        </span>
      ) : null}
    </div>
  );
}

export function TurnStatusStrip({
  mode = "inactive",
  statusText = null,
  statusLines = null,
  timerSnapshot = null,
  showTimer = false,
  timerStatusType,
  timerStatusKind,
}) {
  const showTimerChip = showTimer && Boolean(timerSnapshot);
  const isInactive = mode === "inactive";
  const isDiscard = timerStatusType === STATUS_TYPES.DISCARDING;

  // Live games read whose turn it is, then what happens now. Replays keep
  // their single descriptive line.
  const lines = mode !== "replay" && statusLines?.owner ? statusLines : null;
  const visible = Boolean(lines || statusText || showTimerChip);
  // The strip arrives and leaves instead of popping; while hidden, Presence
  // keeps the last strip on screen for its exit.
  if (!visible) return <Presence show={false} />;

  const stripClassName = joinClassNames(
    "turn-control-strip flex min-h-[3.45rem] max-w-[21rem] items-stretch overflow-hidden rounded-panel",
    showTimerChip ? "min-w-[16.5rem]" : "min-w-[11rem]",
    !showTimerChip && "turn-control-strip--no-timer",
    isInactive && "turn-control-strip--inactive",
    isDiscard && "turn-control-strip--discard"
  );

  return (
    <Presence show className="flex justify-end">
      <div className={stripClassName} data-turn-status-mode={mode}>
      {lines ? (
        <TurnStatusLines lines={lines} align={showTimerChip ? "start" : "center"} />
      ) : statusText ? (
        <div
          className={joinClassNames(
            "turn-control-strip__status flex min-w-0 flex-1 items-center px-ui-4 py-ui-2 type-hud-status-desktop",
            showTimerChip ? "text-left" : "justify-center text-center"
          )}
        >
          {statusText}
        </div>
      ) : null}
      {showTimerChip ? (
        <TurnTimerSegment
          timerSnapshot={timerSnapshot}
          statusType={timerStatusType}
          statusKind={timerStatusKind}
        />
      ) : null}
      </div>
    </Presence>
  );
}
