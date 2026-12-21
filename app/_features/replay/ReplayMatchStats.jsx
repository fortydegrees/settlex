import { useDeferredValue } from "react";
import { MatchStatsSheet } from "../game/dialogs/MatchStatsSheet";

// The board and its camera persist across the live/replay hand-off. The
// scroll position belongs to this match alone, even in the replay library.
export default function ReplayMatchStats({
  identity, review, session, prepare, onClose, onHideResult, onStartReplay, ...props
}) {
  // Only pre-render charts after the winner card has finished opening.
  // An explicit request to see stats can still open the sheet immediately.
  const keepMounted = useDeferredValue(Boolean(review && prepare), false);
  return <MatchStatsSheet keepMounted={keepMounted} {...props} key={identity} stats={review?.stats} scores={review?.scores}
    currentEventIndex={session?.eventIndex}
    onClose={() => {
      onClose();
      if (!session) onStartReplay();
      else if (session.resultsOpen) onHideResult();
    }} />;
}
