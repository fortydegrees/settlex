import { useMemo } from "react";
import { deriveMatchStats } from "../../../lib/replays/deriveMatchStats";
import { MatchStatsSheet } from "../game/dialogs/MatchStatsSheet";

export default function ReplayMatchStats({ replay, frames, timeline, ...props }) {
  const stats = useMemo(
    () =>
      replay && replay.isComplete !== false && frames.length
        ? deriveMatchStats({ match: replay.match, participants: replay.participants, frames, timeline })
        : null,
    [replay, frames, timeline],
  );
  return <MatchStatsSheet {...props} stats={stats} />;
}
