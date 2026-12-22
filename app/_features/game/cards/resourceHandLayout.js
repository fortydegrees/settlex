import { STANDARD_RESOURCES } from "../../theme/gameAssets";
import { countActionResources } from "../hud/resourceActionSelection";
import { getCardStackLayout } from "./CardStackLayout";

// Keep an insertion point for every type, even when the last copy is
// in the drawer. Only held cards and committed payouts occupy space.
export function getResourceSlots({ counts, incoming, action, trade }) {
  const discard = action?.kind === "discard" && action.selecting ? action : null;
  const given = trade?.selecting ? countActionResources(trade.trade.give) : {};
  // Open drawers already use the full confirmed hand, even mid-payout.
  const pending = trade || action ? null : incoming;
  return STANDARD_RESOURCES.map(resource => {
    // A confirmed trade already changed the hand on the server. Its receive
    // row still owns the new cards until the last flight finishes.
    const receiving = trade?.completed?.receive?.[resource] ?? 0;
    const count = discard ? discard.remaining(resource)
      : Math.max(0, (counts[resource] ?? 0) - (given[resource] ?? 0) - receiving);
    const arriving = receiving + (pending?.[resource] ?? 0);
    return {
      resource, count, arriving,
      discardControl: discard ? { enabled: discard.canPick(resource) } : undefined,
      tradeControl: trade ? {
        enabled: trade.canGive(resource),
        rate: trade.rates[resource],
        delta: trade.deltas[resource] ?? 0,
      } : undefined,
    };
  });
}

// A slight overlap still leaves each card easy to count. Show a number for
// large overlapping groups, hidden copies or mostly obscured faces.
function needsCount(count, stack, cardWidth) {
  return count > 1 && (count > stack.visibleCount || stack.offset < cardWidth * 0.5
    || (count > 5 && stack.offset < cardWidth));
}

// Leave a gap between types and distribute spare room among duplicate copies.
// In phone drawers reserve the tap area before spacing out the card faces.
export function layoutResourceCards(slots, width, compact = false, preferred = compact ? 32 : 36) {
  const sizes = slots.map(slot => slot.count + slot.arriving);
  const groups = sizes.filter(Boolean).length || 1;
  const pairs = sizes.filter(size => size > 1).length;
  const copies = sizes.reduce((sum, n) => sum + Math.max(0, n - 1), 0);
  const space = width - preferred * groups - (preferred + 3) * copies;
  const drawer = compact && slots.some(slot => slot.discardControl || slot.tradeControl);
  const phoneHand = compact && !drawer;
  const gap = Math.min(9, width / (groups * 3), Math.max(phoneHand ? 3 : 6, space / groups));
  // In the phone hand the badge can carry the count. Leave a thin edge
  // for duplicates before sacrificing the size of the front face.
  const edge = phoneHand ? 1 / 32 : 0.25;
  const cardWidth = Math.min(preferred, (width - gap * groups) / (groups + pairs * edge));
  const minWidth = drawer ? Math.min(44, width / groups) : 0;
  const base = Math.max(minWidth, cardWidth + gap);
  const room = Math.max(0, width - base * groups);
  // Below four pixels per edge, use a few representative faces and the count.
  const crowded = room + pairs * (base - cardWidth - gap) < copies * 4;
  const extraCards = sizes.map(size => Math.max(0, (crowded ? Math.min(3, size) : size) - 1));
  const perCopy = room / Math.max(1, extraCards.reduce((sum, n) => sum + n, 0));
  const measured = slots.map((slot, i) => {
    const stack = getCardStackLayout({
      count: sizes[i], cardWidth, stackOffset: crowded ? cardWidth * 0.65 : cardWidth + 3,
      maxStackWidth: base - gap + extraCards[i] * perCopy, maxVisible: crowded ? 3 : undefined,
    });
    return { slot, stack, groupWidth: Math.max(minWidth, stack.width + gap) };
  });
  const used = measured.reduce((sum, { stack, groupWidth }) => stack.isEmpty ? sum : sum + groupWidth, 0);
  let cursor = (width - used) / 2;
  return measured.map(({ slot, stack, groupWidth }) => {
    const left = stack.isEmpty ? Math.min(cursor, width - groupWidth) : cursor;
    if (!stack.isEmpty) cursor += groupWidth;
    return {
      ...slot, left, width: groupWidth, faceWidth: stack.width, cardWidth, step: stack.offset,
      visibleCount: stack.visibleCount,
      showBadge: needsCount(slot.count, stack, cardWidth),
      reserveBadge: needsCount(slot.count + slot.arriving, stack, cardWidth),
    };
  });
}
