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

export const buildMaritimeTradeTransfers = (payload) => [
  ...(payload.give ?? []).map((resource) => ({
    kind: "resource",
    resource,
    fromKind: "player",
    toKind: "bank",
    fromPlayerId: payload.playerId,
    hidden: false
  })),
  ...(payload.receive ?? []).map((resource) => ({
    kind: "resource",
    resource,
    fromKind: "bank",
    toKind: "player",
    toPlayerId: payload.playerId,
    hidden: false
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
    cueName: "resource:travel:start"
  }
];
