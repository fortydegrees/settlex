export const getVpDisplay = ({ publicPoints, totalPoints, isMe, revealHand = false }) => {
  const safePublic = publicPoints ?? 0;
  const safeTotal = totalPoints ?? 0;
  if (isMe) return String(Math.max(safePublic, safeTotal));
  if (revealHand && safeTotal > safePublic) {
    const hidden = safeTotal - safePublic;
    return `${safePublic} (+${hidden})`;
  }
  return `${safePublic}`;
};
