import { notFound } from "next/navigation";
import { ReplayImportClient } from "../../../_features/dev/replay-import/ReplayImportClient";

export default async function LocalReplayPage({ params, searchParams }) {
  if (process.env.NODE_ENV !== "development") notFound();
  // Capture checkpoints and bot notes stay hidden unless ?diagnostics=1;
  // the post-game analysis prototype shows with ?analysis=1.
  const query = await searchParams;
  return <ReplayImportClient gameId={(await params).gameId}
    showReplayDiagnostics={query?.diagnostics === "1"}
    showReplayAnalysis={query?.analysis === "1"} />;
}
