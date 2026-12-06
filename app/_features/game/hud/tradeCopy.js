import { STANDARD_RESOURCES } from "../../theme/gameAssets";
import { countActionResources } from "./resourceActionSelection";

const plural = (count, resource) => `${count} ${resource.toLowerCase()}`;
const describeCards = (cards) => Object.entries(countActionResources(cards))
  .map(([resource, count]) => plural(count, resource))
  .join(" and ");

// The ruleset is not part of the drawer's view, so a rate names its source:
// the bank (4), a generic port (3) or a resource port (2).
function describeRate(resource, rate) {
  const source = rate >= 4 ? "bank" : rate === 3 ? "port" : `${resource.toLowerCase()} port`;
  return `${source} ${rate}:1`;
}

export function tradeGiveCaption(action) {
  const kinds = STANDARD_RESOURCES.filter((resource) => action.trade.give.includes(resource));
  if (!kinds.length) return "You give";
  return `You give · ${kinds.map((resource) => describeRate(resource, action.rates[resource])).join(" and ")}`;
}

export function tradeHint(action) {
  if (!action.trade.give.length) return "Tap a lit card in your hand";
  const selected = action.trade.receive.length;
  if (selected < action.capacity) {
    if (selected) return `${selected} of ${action.capacity} selected. Choose ${action.capacity - selected} more.`;
    return action.capacity > 1 ? `Now tap ${action.capacity} cards you want` : "Now tap the card you want";
  }
  return `${describeCards(action.trade.give)} for ${describeCards(action.trade.receive)}`;
}
