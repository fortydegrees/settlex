export const getVpDisplay = ({ publicPoints, totalPoints, isMe }) => {
  const safePublic = publicPoints ?? 0;
  const safeTotal = totalPoints ?? 0;
  return String(isMe ? Math.max(safePublic, safeTotal) : safePublic);
};
