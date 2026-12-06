import { bestTradeRate } from "@settlehex/game-core";
import { STANDARD_RESOURCES } from "../../theme/gameAssets";
import { countActionResources } from "./resourceActionSelection";

export const EMPTY_TRADE = Object.freeze({ give: [], receive: [] });

export function getTradeRates({ core, coreTopology, playerId }) {
  if (!core || !coreTopology || playerId == null) return {};
  return Object.fromEntries(
    STANDARD_RESOURCES.map((resource) => [resource, bestTradeRate(core, coreTopology, String(playerId), resource)])
  );
}

export function getBankStock(core) {
  return core?.ruleset?.bank?.finite ? countActionResources(core.bank?.resources ?? []) : null;
}

export function getTradeReceiveCapacity(give, rates) {
  return Object.entries(countActionResources(give)).reduce(
    (total, [resource, count]) => total + (rates[resource] > 0 ? Math.floor(count / rates[resource]) : 0),
    0
  );
}

export function canGiveResource({ trade, hand, rates, resource }) {
  const rate = rates[resource];
  if (!STANDARD_RESOURCES.includes(resource) || !(rate > 0)) return false;
  const held = countActionResources(hand)[resource] ?? 0;
  const given = countActionResources(trade.give)[resource] ?? 0;
  return held - given >= rate;
}

export function giveResource(selection) {
  const { trade, rates, resource } = selection;
  if (!canGiveResource(selection)) return trade;
  return {
    give: [...trade.give, ...Array(rates[resource]).fill(resource)],
    // You cannot receive a kind you give.
    receive: trade.receive.filter((card) => card !== resource),
  };
}

// Give cards render grouped by kind in STANDARD_RESOURCES order; this numbers
// the cards just added for `resource` by where they sit in that rendered order.
export function getGiveSlotIndexes(nextGive, resource, alreadyGiven) {
  const kind = STANDARD_RESOURCES.indexOf(resource);
  const before = nextGive.filter((card) => STANDARD_RESOURCES.indexOf(card) < kind).length;
  const added = nextGive.filter((card) => card === resource).length - alreadyGiven;
  return Array.from({ length: Math.max(added, 0) }, (_, i) => before + alreadyGiven + i);
}

export function takeBackResource({ trade, rates, resource }) {
  const rate = rates[resource];
  if (!Number.isInteger(rate) || rate < 1) return trade;
  const give = [...trade.give];
  for (let i = 0; i < rate; i++) {
    const index = give.lastIndexOf(resource);
    if (index === -1) return trade;
    give.splice(index, 1);
  }
  return { give, receive: trade.receive.slice(0, getTradeReceiveCapacity(give, rates)) };
}

function nextReceive({ trade, rates, bank, resource }) {
  if (!STANDARD_RESOURCES.includes(resource) || trade.give.includes(resource)) return null;
  const capacity = getTradeReceiveCapacity(trade.give, rates);
  if (capacity === 0) return null;
  // When every pick is used, a new pick replaces the last one.
  const kept = trade.receive.length < capacity ? trade.receive : trade.receive.slice(0, capacity - 1);
  if (bank && (bank[resource] ?? 0) <= (countActionResources(kept)[resource] ?? 0)) return null;
  return [...kept, resource];
}

export function canReceiveResource(selection) {
  return nextReceive(selection) !== null;
}

export function receiveResource(selection) {
  const receive = nextReceive(selection);
  return receive ? { ...selection.trade, receive } : selection.trade;
}

export function unreceiveResource({ trade, resource }) {
  const index = trade.receive.lastIndexOf(resource);
  if (index < 0) return trade;
  return { ...trade, receive: trade.receive.filter((_, position) => position !== index) };
}

export function reconcileTrade({ trade, hand, rates, bank }) {
  let next = EMPTY_TRADE;
  for (const [resource, count] of Object.entries(countActionResources(trade.give))) {
    const times = rates[resource] > 0 ? Math.floor(count / rates[resource]) : 0;
    for (let i = 0; i < times; i += 1) next = giveResource({ trade: next, hand, rates, resource });
  }
  for (const resource of trade.receive) next = receiveResource({ trade: next, rates, bank, resource });
  const unchanged = next.give.length === trade.give.length && next.receive.length === trade.receive.length;
  return unchanged ? trade : next;
}

export function getTradePayload({ trade, hand, rates, bank }) {
  const capacity = getTradeReceiveCapacity(trade.give, rates);
  if (capacity === 0 || trade.receive.length !== capacity) return undefined;
  const held = countActionResources(hand);
  const given = countActionResources(trade.give);
  for (const [resource, count] of Object.entries(given)) {
    if (count % rates[resource] !== 0 || (held[resource] ?? 0) < count) return undefined;
  }
  if (trade.receive.some((resource) => given[resource])) return undefined;
  if (bank) {
    const wanted = countActionResources(trade.receive);
    if (Object.entries(wanted).some(([resource, count]) => (bank[resource] ?? 0) < count)) return undefined;
  }
  return { give: [...trade.give], receive: [...trade.receive] };
}

export function getTradeDeltas(trade) {
  const deltas = {};
  for (const card of trade.give) deltas[card] = (deltas[card] ?? 0) - 1;
  for (const card of trade.receive) deltas[card] = (deltas[card] ?? 0) + 1;
  return deltas;
}

export function getMaritimeTradeResult(log = [], playerId, afterLogId = -Infinity) {
  const entry = log.findLast((row) => (
    row.type === "trade:maritime" && String(row.actorId) === String(playerId) && row.id > afterLogId
  ));
  return entry ? { id: entry.id, give: entry.data?.give ?? {}, receive: entry.data?.receive ?? {} } : null;
}

export function getTradeFromResult(result) {
  const expand = (counts) => STANDARD_RESOURCES.flatMap((resource) => {
    const count = counts?.[resource];
    return Number.isSafeInteger(count) && count > 0 ? Array(count).fill(resource) : [];
  });
  return { give: expand(result?.give), receive: expand(result?.receive) };
}

// Once confirmed, the drawer shows the trade that was sent, as sent: the
// post-trade hand no longer covers it, so it must not be reconciled again.
export function getShownTrade({ draft, submitted, pending, completed }) {
  if (completed) return submitted ?? getTradeFromResult(completed);
  return pending && submitted ? submitted : draft;
}
