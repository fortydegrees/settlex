export function getOpponentHudLayout({
  opponents = [],
  isNeutralViewer = false,
  isPhoneLayout = false,
  isReplay = false,
  pendingDiscards,
} = {}) {
  if (isPhoneLayout && !isReplay) {
    const visibleOpponent = opponents.find((opponent) => pendingDiscards?.includes(opponent.id))
      ?? opponents[0];
    return { topOpponents: visibleOpponent ? [visibleOpponent] : [], bottomOpponent: null };
  }

  if (isNeutralViewer && opponents.length === 2) {
    return {
      topOpponents: [opponents[1]],
      bottomOpponent: opponents[0]
    };
  }

  return {
    topOpponents: opponents,
    bottomOpponent: null
  };
}
