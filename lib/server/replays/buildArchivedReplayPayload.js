import { buildArchivedNotationFrames } from "../../replays/archivedReplayPayload.js";
import { selectReplayAnalysis } from "../../replays/replayAnalysis.js";
import { buildReplayFrames as buildLegacyFrames } from "./buildReplayFrames.js";

// Post-game SettleGraph analysis travels with the replay, keyed to the frames
// the chosen source shows. Absent when the game was not analysed.
const withAnalysis = (payload, archive, sourceKind) => {
  const analysis = selectReplayAnalysis(archive.analysis, sourceKind);
  return analysis ? { ...payload, analysis } : payload;
};

// Select a presentation source once for every finished-archive entry point.
// Metadata excludes raw controller history; the notation path sends only the
// compact record, never duplicated per-frame board/log prefixes.
export const buildArchivedReplayPayload = (
  archive,
  { buildReplayFrames = buildLegacyFrames } = {}
) => {
  const replay = {
    match: archive.match,
    participants: archive.participants,
    ...(archive.ratingResult ? { ratingResult: archive.ratingResult } : {}),
    chatMessages: archive.chatMessages ?? [],
    isComplete: true,
  };
  let fallbackReason = archive.notation?.status === "unavailable" ? "unavailable" : "not-recorded";
  if (archive.notation?.status === "ready") {
    fallbackReason = "invalid";
    try {
      const record = archive.notation.record;
      buildArchivedNotationFrames(replay, record);
      return withAnalysis({ replay: { ...replay, source: { kind: "notation" } }, record }, archive, "notation");
    } catch {
      // Missing support, corrupt data, or geometry/identity mismatch must not
      // make a retained legacy replay inaccessible. Never reinterpret a profile.
    }
  }
  const frames = buildReplayFrames({
    initialState: archive.initialState,
    log: archive.log,
    finalState: archive.finalState,
  });
  if (!frames.length) throw new Error("Replay has no valid frames");
  return withAnalysis({ replay: { ...replay, source: { kind: "legacy", fallbackReason } }, frames }, archive, "legacy");
};
