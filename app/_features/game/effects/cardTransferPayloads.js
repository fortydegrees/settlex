export const buildDevCardBuyTransfer = (payload) => [
  {
    kind: "dev",
    fromKind: "bank",
    toKind: "player",
    toPlayerId: payload.playerId,
    cueName: "devcard:buy:public",
    startScale: 0.72
  }
];

export function presentDevCardPurchase({ payload, effectId, isDuel, onComplete }, playerId, reveal, transfer) {
  if (playerId != null && String(payload.playerId) === String(playerId)) {
    return reveal(payload, onComplete);
  }
  // The bank sends a back to everyone else's view, even on the last draw.
  return transfer({ transfers: buildDevCardBuyTransfer(payload), effectId, isDuel }, onComplete);
}

// Seconds between cards leaving a hand (decided by ear, 2026-12-03): a trade's
// given cards are spaced wider than a discard's, so each one reads.
export const TRADE_GIVE_STAGGER = 0.11;
export const DISCARD_STAGGER = 0.08;

// The move appends one log entry and then names its effect after the new
// sequence number, so a submission can predict the id before it is sent.
export const getMaritimeTradeEffectId = ({ playerId, turn, gameLogSeq }) =>
  `trade:maritime:${playerId}:turn-${turn ?? "unknown"}:log-${(gameLogSeq ?? 0) + 1}`;

export const buildMaritimeTradeTransfers = (payload, submission) => {
  const matches = Boolean(submission) && submission.effectId === payload.effectId;
  const giveCards = payload.give ?? [];
  const give = matches ? submission.slots.filter((slot) => slot.side === "give") : [];
  const receive = matches ? submission.slots.filter((slot) => slot.side === "receive") : [];
  // The drawer renders give cards grouped by kind, but payload.give follows tap order,
  // so pair each given card with the next unused drawer slot of the same resource.
  const giveQueues = new Map();
  for (const slot of give) {
    giveQueues.set(slot.resource, [...(giveQueues.get(slot.resource) ?? []), slot]);
  }
  const giveSlots = giveCards.map((resource) => giveQueues.get(resource)?.shift());
  const giveFrom = giveSlots.every(Boolean);
  // Picked bank cards show once per kind; repeat that slot for each card of the kind.
  const receiveSlot = (resource) => receive.find((slot) => slot.resource === resource);
  return [
    ...giveCards.map((resource, index) => ({
      kind: "resource",
      resource,
      fromKind: "player",
      toKind: "bank",
      fromPlayerId: payload.playerId,
      hidden: false,
      cueName: "resource:travel:out",
      stagger: TRADE_GIVE_STAGGER,
      ...(giveFrom ? { discardSlot: giveSlots[index] } : {}),
    })),
    ...(payload.receive ?? []).map((resource) => ({
      kind: "resource",
      resource,
      fromKind: "bank",
      toKind: "player",
      toPlayerId: payload.playerId,
      hidden: false,
      wave: 1,
      ...(receiveSlot(resource) ? { discardSlot: receiveSlot(resource) } : {}),
    })),
  ];
};

export function buildDiscardTransfers(payload, submission) {
  const resources = payload.resources ?? [];
  // Slot order distinguishes duplicate resources. Unmatched effects, including
  // discards from another seat, use the normal hand anchors.
  const slots = submission?.slots;
  const fromTray = slots?.length === resources.length && submission.effectId === payload.effectId &&
    slots.every((slot, index) => slot.resource === resources[index]);
  return resources.map((resource, index) => ({
    kind: "resource",
    resource,
    fromKind: "player",
    toKind: "discard",
    fromPlayerId: payload.playerId,
    hidden: false,
    endScale: 0.72,
    cueName: "resource:travel:out",
    stagger: DISCARD_STAGGER,
    ...(fromTray ? { discardSlot: slots[index] } : {}),
  }));
}

export const buildRobberStealTransfers = ({ payload, visibleResource }) => [
  {
    kind: "resource",
    resource: visibleResource ?? "hidden",
    fromKind: "player",
    toKind: "player",
    fromPlayerId: payload.victimId,
    toPlayerId: payload.thiefId,
    ...(visibleResource
      ? {}
      : { toElementId: `p${payload.thiefId}-resources` }),
    hidden: !visibleResource,
    cueName: "resource:steal"
  }
];
