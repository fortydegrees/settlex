import { notFound } from "next/navigation";
import { ReplayPageClient } from "../../_features/replay/ReplayPageClient";
import record from "../../../docs/notation/examples/settlehex-complete.han.json";

// Post-game analysis prototype on the bundled complete notation game. The
// replay panel's chart section gains Dice luck and Production views. For a
// real duel, open /dev/replay-import/<game>?analysis=1 with local replays set up.
const participants = record.players.map((seat, index) => ({
  seatId: String(index),
  usernameSnapshot: ["HarbourFox", "BrickAndMortar", "RoadScholar"][index] ?? `Player ${seat}`,
  avatarColorSnapshot: ["sky", "orange", "green"][index],
  result: index === 0 ? "win" : "loss",
}));
const replay = {
  match: { replayId: "analysis-example", bgioMatchId: "analysis-example", playerCount: participants.length, winnerSeatId: "0" },
  participants,
  chatMessages: [],
  isComplete: true,
  source: { kind: "notation" },
};

export default async function AnalysisPrototypePage({ searchParams }) {
  if (process.env.NODE_ENV !== "development") notFound();
  // ?analysis=0 shows today's replay panel for comparison.
  const showReplayAnalysis = (await searchParams)?.analysis !== "0";
  return <ReplayPageClient replay={replay} record={record} initialPerspectivePlayerID="0"
    showReplayAnalysis={showReplayAnalysis} />;
}
