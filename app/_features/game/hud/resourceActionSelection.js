import { STANDARD_RESOURCES } from "../../theme/gameAssets";

export function countActionResources(resources = []) {
  const counts = {};
  for (const card of resources) counts[card] = (counts[card] ?? 0) + 1;
  return counts;
}

export function getResourceActionCapacity({ kind, core, hand }) {
  if (kind === "discard") return countActionResources(hand);
  if (kind === "dev-yop" && core?.ruleset?.bank?.finite) {
    return countActionResources(core.bank.resources);
  }
  return Object.fromEntries(STANDARD_RESOURCES.map((card) => [card, Infinity]));
}

export function reconcileResourceSelection(cards, capacity, count) {
  const chosen = [];
  const remaining = { ...capacity };
  for (const card of cards) {
    if (chosen.length === count) break;
    if (!STANDARD_RESOURCES.includes(card) || !(remaining[card] > 0)) continue;
    remaining[card] -= 1;
    chosen.push(card);
  }
  return chosen;
}

export function canSelectResource({ kind, chosen, capacity, count, resource }) {
  return STANDARD_RESOURCES.includes(resource) && (
    kind === "dev-monopoly" || (
      chosen.length < count && (countActionResources(chosen)[resource] ?? 0) < (capacity[resource] ?? 0)
    )
  );
}

export function selectResource(selection) {
  const { kind, chosen, resource } = selection;
  if (!canSelectResource(selection)) return chosen;
  if (kind === "dev-monopoly") return chosen[0] === resource ? [] : [resource];
  return [...chosen, resource];
}

export function getResourceActionPayload(kind, cards, count, capacity) {
  if (cards.length !== count || reconcileResourceSelection(cards, capacity, count).length !== count) return undefined;
  return kind === "dev-monopoly" ? cards[0] : cards;
}

export function getDiscardedCards(log = [], playerId, turn) {
  const entry = log.findLast((row) => (
    row.type === "discard" && String(row.actorId) === String(playerId) && row.turn === turn
  ));
  if (!entry?.data?.resources) return null;
  const cards = Object.entries(entry.data.resources).flatMap(([card, count]) => (
    STANDARD_RESOURCES.includes(card) && Number.isSafeInteger(count) && count > 0
      ? Array(count).fill(card)
      : []
  ));
  return cards.length ? { id: entry.id, cards, forced: entry.forced === true } : null;
}

export function getResourceActionState({ log, playerId, turn, needsToDiscard, devPlayMode }) {
  if (needsToDiscard) return { kind: "discard", completed: null };
  if (devPlayMode) return { kind: devPlayMode, completed: null };
  // Resolving the last discard can skip the robber stage entirely. Read the
  // current turn's accepted result even if the next frame has already advanced.
  const completed = getDiscardedCards(log, playerId, turn);
  return { kind: completed ? "discard" : null, completed };
}

export function getResourceActionShortcut(event) {
  if (event.defaultPrevented || event.repeat || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return null;
  if (event.target?.closest?.('input, textarea, select, [contenteditable], [role="dialog"], [role="alertdialog"]')) return null;
  if (event.key === "Backspace") return "return";
  if (event.key === "Enter") {
    return event.target?.closest?.('button, a[href], [role="button"]') ? null : "confirm";
  }
  return /^[1-5]$/.test(event.key ?? "") ? STANDARD_RESOURCES[Number(event.key) - 1] : null;
}

export function getTradeShortcut(event, { canConfirm = false } = {}) {
  if (event.key === "Escape") {
    if (event.defaultPrevented || event.repeat || event.isComposing) return null;
    if (event.target?.closest?.('input, textarea, select, [contenteditable], [role="dialog"], [role="alertdialog"]')) return null;
    return "close";
  }
  if (event.key === "Enter" && canConfirm) {
    // Every trade starts from a button, so focus usually sits on a card or the
    // Trade dock card. A ready trade confirms from there instead of re-activating
    // it. Quantity badges and avatar controls keep their own Enter action.
    if (event.defaultPrevented || event.repeat || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return null;
    if (event.target?.closest?.('input, textarea, select, [contenteditable], [role="dialog"], [role="alertdialog"], [data-trade-close], [data-resource-pick-count], [data-player-chat]')) return null;
    return "confirm";
  }
  return getResourceActionShortcut(event);
}
