export const DEFAULT_STACK_MAX_WIDTH = 90;

export const cardHeightForWidth = width => width * 72 / 52;

export const getCardStackLayout = ({
  count,
  incoming = 0,
  cardWidth,
  stackOffset,
  maxVisible,
  maxStackWidth,
  badgeMinCount = 3,
}) => {
  const safeCount = Math.max(0, count ?? 0);
  const isEmpty = safeCount === 0;
  // Make space on approach. Only landed cards count towards the badge.
  const slots = safeCount + incoming;
  const visibleCount = Math.max(1, Math.min(slots, maxVisible ?? slots));
  const idealWidth = cardWidth + (visibleCount - 1) * stackOffset;
  const cappedWidth =
    maxStackWidth && idealWidth > maxStackWidth
      ? Math.max(cardWidth, maxStackWidth)
      : idealWidth;
  const offset =
    visibleCount > 1 ? (cappedWidth - cardWidth) / (visibleCount - 1) : 0;
  const showBadge = safeCount >= badgeMinCount;

  return {
    visibleCount,
    width: cappedWidth,
    offset,
    isEmpty,
    showBadge,
  };
};
