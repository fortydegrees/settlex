import { notFound } from "next/navigation";
import { ReplayImportClient } from "../../../_features/dev/replay-import/ReplayImportClient";

export default async function LocalReplayPage({ params, searchParams }) {
  if (process.env.NODE_ENV !== "development") notFound();
  // Capture checkpoints and bot notes stay hidden unless ?diagnostics=1.
  return <ReplayImportClient gameId={(await params).gameId}
    showReplayDiagnostics={(await searchParams)?.diagnostics === "1"} />;
}
