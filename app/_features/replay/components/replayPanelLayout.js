const REPLAY_MOBILE_DOCK_BASE_CLASS_NAME =
  "pointer-events-none fixed inset-x-3 bottom-[calc(0.6rem+env(safe-area-inset-bottom))] z-[55] mx-auto max-w-[28rem]";
const REPLAY_MOBILE_SEATED_DOCK_CLASS_NAME =
  "pl-[6.25rem] min-[400px]:pl-[6.75rem]";

// Leave room for the board and both hands between the feed and the controls.
export const REPLAY_RAIL_MIN_WIDTH = 1200;
export const REPLAY_RAIL_WIDTH_CLASS_NAME = "replay-rail-width";

// The expanded chart and controls need about 39rem above the hand.
// Always respect a manual toggle, including after resizing or leaving Results.
export function isReplayChartOpen({ width, height, perspectiveId, preference }) {
  return preference ?? (width < REPLAY_RAIL_MIN_WIDTH || perspectiveId == null || height >= 880);
}

export const REPLAY_RAIL_THUMB_PX = 17;

// The native thumb's centre travels from half a thumb inside the left edge to
// half a thumb short of the right one, so the fill and the turn ticks have to
// follow that inset travel instead of the raw percentage — otherwise they drift
// away from the knob by up to half a thumb at each end of the match.
export const getReplayRailOffset = (ratio) => {
  const clamped = Math.min(Math.max(Number(ratio) || 0, 0), 1);
  return `calc(${clamped * 100}% + ${
    (0.5 - clamped) * REPLAY_RAIL_THUMB_PX
  }px)`;
};

// The two seat buttons truncate their labels within equal-width segments.
export const shouldUseSegmentedReplayPerspective = (players = []) => players.length === 2;

// Board sits between the two seats, so the control reads as a spatial choice.
export const getSegmentedReplayPerspectiveOptions = (players = []) =>
  [players[0], { id: null, name: "Board" }, ...players.slice(1)].filter(
    Boolean
  );

// Capture checkpoints, warnings and bot annotations come from local replay
// files. They help when reviewing captures, so only an explicit diagnostics
// view shows them; players never see them.
export const getReplayDiagnosticLines = ({
  replayMetadata = null,
  currentEvent = null,
  showDiagnostics = false,
} = {}) => {
  if (!showDiagnostics) return [];
  const checkpoint = replayMetadata?.checkpoint?.label;
  const decision = currentEvent?.annotation?.decision?.label;
  return [
    checkpoint ? `Checkpoint: ${checkpoint}` : null,
    decision ? `Chosen move: ${decision}` : null,
    ...(replayMetadata?.warnings ?? []),
    ...(currentEvent?.annotation?.notes ?? []),
  ].filter(Boolean);
};

export const getReplayMobileDockClassName = (perspectiveId, sideHands = false) =>
  `${REPLAY_MOBILE_DOCK_BASE_CLASS_NAME}${
    perspectiveId == null && !sideHands ? "" : ` ${REPLAY_MOBILE_SEATED_DOCK_CLASS_NAME}`
  }`;
