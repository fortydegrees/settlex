import { countActionResources } from "./resourceActionSelection";

const plural = (count, resource) => `${count} ${resource.toLowerCase()}`;
const describeCards = (cards) => Object.entries(countActionResources(cards))
  .map(([resource, count]) => plural(count, resource))
  .join(" and ");

export function tradeHint(action) {
  if (!action.trade.give.length) return "Tap a lit card in your hand";
  const selected = action.trade.receive.length;
  if (selected < action.capacity) {
    if (selected) return `${selected} of ${action.capacity} selected. Choose ${action.capacity - selected} more.`;
    return action.capacity > 1 ? `Now tap ${action.capacity} cards you want` : "Now tap the card you want";
  }
  return `${describeCards(action.trade.give)} for ${describeCards(action.trade.receive)}`;
}
