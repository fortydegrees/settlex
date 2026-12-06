// The new owner hears the claim fanfare and the previous owner hears its
// mirror, including when an award becomes unclaimed. Other viewers hear neither.
export const AWARD_CUES = {
  longestRoad: { claim: "award:claim:road", lost: "award:lost:road" },
  largestArmy: { claim: "award:claim:army", lost: "award:lost:army" }
};

export function resolveAwardCue({ awardType, playerId, previousOwnerId, viewerPlayerId }) {
  if (viewerPlayerId == null) return null;
  const cues = AWARD_CUES[awardType] ?? AWARD_CUES.longestRoad;
  const viewer = String(viewerPlayerId);
  if (playerId != null && String(playerId) === viewer) return cues.claim;
  if (previousOwnerId != null && String(previousOwnerId) === viewer) return cues.lost;
  return null;
}
