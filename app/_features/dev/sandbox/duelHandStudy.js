export function studyHand(cards, count) {
  if (!/^[0-7]$/.test(count) || Number(count) >= cards.length) return cards;
  // Deal different types first, then add duplicate faces to existing stacks.
  const distinct = [...new Set(cards)];
  const extras = cards.filter((card, i) => cards.indexOf(card) !== i);
  return [...distinct, ...extras].slice(0, Number(count));
}
