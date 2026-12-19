export function getHandDuringParkedDevCardPlay(cards, cardType) {
  // Choice cards stay in the authoritative hand until confirmation. Road Building
  // is consumed as soon as its first road can be placed.
  if (cardType !== "yearOfPlenty" && cardType !== "monopoly") return cards;
  const parkedIndex = cards.indexOf(cardType);
  return parkedIndex < 0 ? cards : cards.filter((_, index) => index !== parkedIndex);
}

export function removeDevCardPlayActor(actors, key) {
  const actor = actors.get(key);
  actor?.intro?.kill();
  actor?.el.remove();
  actors.delete(key);
}

// Confirmed game state also covers the one-road case, ending a turn early,
// and reconnecting after the final action skipped the regular exit effect.
export function syncParkedDevCards(actors, play) {
  for (const [key, actor] of actors) {
    if (actor.resolving || actor.payload.debugReplay || actor.payload.cardType === "knight") continue;
    if (key !== play?.effectId) {
      removeDevCardPlayActor(actors, key);
    } else if (play.type === "roadBuilding") {
      actor.showRoadsLeft?.(play.pendingRoads);
    }
  }
}

export function removeStaleKnightActors(actors, pendingKnight) {
  const releasedPlayers = [];
  for (const [key, actor] of actors) {
    if (actor.payload.cardType !== "knight" || actor.payload.debugReplay ||
        actor.resolving || key === pendingKnight?.effectId) continue;
    removeDevCardPlayActor(actors, key);
    releasedPlayers.push(actor.payload.playerId);
  }
  return releasedPlayers;
}

export const createKnightDisplayOverride = (payload) => {
  if (!payload || payload.cardType !== "knight") return null;
  return {
    playerId: payload.playerId,
    knightsPlayed: payload.previousKnightsPlayed,
    largestArmyOwnerId: payload.previousLargestArmyOwnerId ?? null
  };
};

export const upsertKnightDisplayOverride = (current, override) => {
  if (!override?.playerId) return current ?? {};
  return {
    ...(current ?? {}),
    [override.playerId]: override
  };
};

export const removeKnightDisplayOverride = (current, playerId) => {
  if (!current || playerId == null) return current ?? {};
  const next = { ...current };
  delete next[playerId];
  return next;
};
