// Stored post-game SettleGraph analysis, and the view of it a replay uses.
// Shared by the game server (which writes it) and the replay payload (which
// sends it), so both agree on the format.

export const ANALYSIS_FORMAT = "settlehex-analysis";
export const ANALYSIS_VERSION = 1;

/**
 * Key a stored analysis to the frames this replay actually shows. Compact
 * (notation) replays have one frame per logical action; legacy replays have
 * one per native move. A position the chosen frames cannot show is dropped.
 * Returns null when there is nothing usable.
 */
export function selectReplayAnalysis(analysis, sourceKind) {
  if (analysis?.format !== ANALYSIS_FORMAT || analysis.version !== ANALYSIS_VERSION) return null;
  if (!Array.isArray(analysis.positions)) return null;
  const key = sourceKind === "notation" ? "logical" : "frame";
  const seen = new Set();
  const positions = [];
  for (const { frame, logical, ...position } of analysis.positions) {
    const frameIndex = key === "logical" ? logical : frame;
    if (!Number.isInteger(frameIndex) || seen.has(frameIndex)) continue;
    seen.add(frameIndex);
    positions.push({ frameIndex, ...position });
  }
  if (!positions.length) return null;
  return { model: analysis.model ?? null, perspective: analysis.perspective, positions };
}
