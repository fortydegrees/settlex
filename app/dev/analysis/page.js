import { notFound } from "next/navigation";
import { ReplayPageClient } from "../../_features/replay/ReplayPageClient";
import duel from "../../_features/dev/fixtures/analysedBotDuel.json";

// Post-game analysis prototype on a SettleGraph bot duel with its precomputed
// analysis (scripts/bots/make-analysed-duel-fixture.mjs). The replay panel
// gains the SettleGraph analysis section and the Dice luck and Production
// charts; the board shows the bot's choices. ?analysis=0 shows today's replay.
const participants = ["Wren", "Ash"].map((name, index) => ({
  seatId: String(index),
  usernameSnapshot: name,
  avatarColorSnapshot: ["sky", "orange"][index],
  result: String(index) === duel.winner.winnerId ? "win" : "loss",
}));
const replay = {
  match: { replayId: "analysis-duel", bgioMatchId: "analysis-duel", playerCount: 2, winnerSeatId: duel.winner.winnerId },
  participants,
  chatMessages: [],
  isComplete: true,
  source: { kind: "notation" },
};

export default async function AnalysisPrototypePage({ searchParams }) {
  if (process.env.NODE_ENV !== "development") notFound();
  const showReplayAnalysis = (await searchParams)?.analysis !== "0";
  return <ReplayPageClient replay={replay} record={duel.record}
    analysis={showReplayAnalysis ? duel.analysis : null} initialPerspectivePlayerID="0"
    showReplayAnalysis={showReplayAnalysis} />;
}
