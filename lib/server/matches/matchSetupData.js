export const getMatchSetupData = (match = {}) =>
  match?.metadata?.setupData ?? match?.setupData ?? null;

// Friend challenges were private two-seat invites, replaced by private lobbies.
// None are created any more, but matches made as one stay in storage, so they
// are still kept out of public lists, matchmaking, alerts and the join route.
export const isFriendChallengeMatch = (match = {}) =>
  getMatchSetupData(match)?.matchKind === "friend_challenge";
