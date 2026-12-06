export const buildDevCardBuyTransfer = (payload) => [
  {
    kind: "dev",
    fromKind: "bank",
    toKind: "player",
    toPlayerId: payload.playerId,
    cueName: "devcard:buy:public",
    startScale: 0.72,
    endScale: 0.86
  }
];

// Seconds between cards leaving a hand (decided by ear, 2026-12-03): a trade's
// given cards are spaced wider than a discard's, so each one reads.
export const TRADE_GIVE_STAGGER = 0.11;
export const DISCARD_STAGGER = 0.08;

export const buildMaritimeTradeTransfers = (payload) => [
  ...(payload.give ?? []).map((resource) => ({
    kind: "resource",
    resource,
    fromKind: "player",
    toKind: "bank",
    fromPlayerId: payload.playerId,
    hidden: false,
    cueName: "resource:travel:out",
    stagger: TRADE_GIVE_STAGGER
  })),
  // Received cards set off once the given cards have reached the bank, so the
  // trade reads (and sounds) as "out, then in".
  ...(payload.receive ?? []).map((resource) => ({
    kind: "resource",
    resource,
    fromKind: "bank",
    toKind: "player",
    toPlayerId: payload.playerId,
    hidden: false,
    wave: 1
  }))
];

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
