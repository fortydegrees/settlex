// Turn indicators separate two facts the game status used to share in
// `activePlayerId`: whose turn it is (the turn owner, who holds the dice) and
// who must act right now (an interrupt such as a discard after a 7).

const normalizeId = (value) =>
  value == null || value === "" ? null : String(value);

const resolveName = (playerId, playerMap = {}) => {
  const value = playerMap?.[playerId];
  if (typeof value === "string" && value.trim()) return value;
  if (value && typeof value === "object" && typeof value.name === "string" && value.name.trim()) {
    return value.name;
  }
  return `Player ${playerId}`;
};

export function getTurnIndicatorState({
  core,
  ctx,
  viewerPlayerId = null,
  isGameOver = false,
} = {}) {
  const viewerId = normalizeId(viewerPlayerId);
  const isPregame = ctx?.phase === "preGame";
  if (isGameOver || isPregame || !ctx) {
    return {
      phase: isGameOver ? "over" : "pregame",
      turnOwnerId: null,
      actorIds: [],
      viewerPlayerId: viewerId,
      viewerIsTurnOwner: false,
      viewerMustAct: false,
      viewerActsOutOfTurn: false,
    };
  }

  const turnOwnerId = normalizeId(ctx.currentPlayer ?? core?.turn?.currentPlayerId);
  const pendingDiscards = core?.turn?.phase === "robberDiscard"
    ? (core.turn.pendingDiscards ?? []).map(normalizeId).filter(Boolean)
    : [];
  const actorIds = pendingDiscards.length
    ? Array.from(new Set(pendingDiscards))
    : turnOwnerId ? [turnOwnerId] : [];
  const viewerIsTurnOwner = viewerId != null && viewerId === turnOwnerId;
  const viewerMustAct = viewerId != null && actorIds.includes(viewerId);

  return {
    phase: core?.phase === "placement" ? "placement" : "main",
    turnOwnerId,
    actorIds,
    viewerPlayerId: viewerId,
    viewerIsTurnOwner,
    viewerMustAct,
    viewerActsOutOfTurn: viewerMustAct && !viewerIsTurnOwner,
  };
}

/** "turn" for the turn owner, "act" for anyone else who must act now. */
export function getSeatTurnRole(turnState, playerId) {
  const id = normalizeId(playerId);
  if (!turnState?.turnOwnerId || id == null) return null;
  if (id === turnState.turnOwnerId) return "turn";
  if (turnState.actorIds.includes(id)) return "act";
  return "waiting";
}

/**
 * Where the dice rest: with the bottom seat ("self"), the seat opposite
 * ("opponent"), or nowhere before the first roll. The bottom seat is the
 * viewer, or for a spectator whichever seat is drawn at the bottom.
 */
export function getDiceSeat(turnState, bottomSeatId = turnState?.viewerPlayerId) {
  if (!turnState || turnState.phase === "placement" || turnState.phase === "pregame") return "hidden";
  if (!turnState.turnOwnerId) return "self";
  return normalizeId(bottomSeatId) === turnState.turnOwnerId ? "self" : "opponent";
}

/** live = yours to roll; fresh = this turn's roll; stale = last turn's faces. */
export function getDiceTone({ turnState, turnPhase, canRoll = false }) {
  if (canRoll) return "live";
  if (!turnState?.turnOwnerId) return "fresh";
  return turnPhase === "preRoll" ? "stale" : "fresh";
}

const STEP_COPY = {
  pregame: { self: null, other: null },
  waiting_for_roll: { self: "Roll the dice", other: "Waiting for their roll" },
  waiting_for_roll_other: { self: "Roll the dice", other: "Waiting for their roll" },
  your_turn: { self: "Build, trade or end your turn", other: "Building and trading" },
  opponent_turn: { self: "Build, trade or end your turn", other: "Building and trading" },
  moving_robber_self: { self: "Move the robber", other: "Moving the robber" },
  moving_robber_other: { self: "Move the robber", other: "Moving the robber" },
  stealing_self: { self: "Choose who to steal from", other: "Stealing a card" },
  stealing_other: { self: "Choose who to steal from", other: "Stealing a card" },
  placing_settlement_self: { self: "Place a settlement", other: "Placing a settlement" },
  placing_settlement_other: { self: "Place a settlement", other: "Placing a settlement" },
  placing_road_self: { self: "Place a road", other: "Placing a road" },
  placing_road_other: { self: "Place a road", other: "Placing a road" },
  placing_city_self: { self: "Place a city", other: "Placing a city" },
  placing_city_other: { self: "Place a city", other: "Placing a city" },
};

const withCount = (text, count) => (count > 0 ? `${text} ${count}` : text);

function getDiscardStep({ turnState, viewerId, playerMap, discardCountByPlayerId }) {
  const others = turnState.actorIds.filter((id) => id !== viewerId);
  if (turnState.viewerMustAct) {
    const own = withCount(turnState.viewerIsTurnOwner ? "Discard" : "You: discard", discardCountByPlayerId[viewerId] ?? 0);
    return {
      text: others.length ? `${own} · they are discarding too` : own,
      tone: "act",
    };
  }
  if (others.length === 1) {
    const [otherId] = others;
    return {
      text: withCount(`${resolveName(otherId, playerMap)} is discarding`, discardCountByPlayerId[otherId] ?? 0),
      tone: "default",
    };
  }
  return { text: "Discarding", tone: "default" };
}

/**
 * Two lines for the status strip, in a fixed order: whose turn it is, then
 * what happens now. Spectators and replays read every step as a description.
 */
export function getTurnStatusLines(status, {
  turnState,
  viewerPlayerId = null,
  playerMap = {},
  discardCountByPlayerId = {},
} = {}) {
  const viewerId = normalizeId(viewerPlayerId);
  if (!status || status.kind === "game_over" || !turnState?.turnOwnerId) {
    return { owner: null, step: { text: status?.title ?? null, tone: "default" } };
  }

  const ownerId = turnState.turnOwnerId;
  const isViewer = viewerId != null && viewerId === ownerId;
  const owner = {
    text: isViewer ? "Your turn" : `${resolveName(ownerId, playerMap)}'s turn`,
    isViewer,
    playerId: ownerId,
  };

  if (status.kind === "discard_self" || status.kind === "discard_other") {
    return {
      owner,
      step: getDiscardStep({ turnState, viewerId, playerMap, discardCountByPlayerId }),
    };
  }

  const copy = STEP_COPY[status.kind];
  const text = copy ? (isViewer ? copy.self : copy.other) : status.title;
  return { owner, step: { text, tone: "default" } };
}

/**
 * Which background-tab alert the local player should get: "your-turn" when the
 * turn is theirs and the game waits on them, "your-move" when they must act on
 * the other player's turn (a discard after their 7), otherwise null.
 */
export function getTurnAttentionReason({
  turnState,
  statusKind = null,
  statusActivePlayerId = null,
  canAlertLocalSeat = false,
} = {}) {
  if (!canAlertLocalSeat || !turnState?.viewerPlayerId) return null;
  if (turnState.phase === "over" || turnState.phase === "pregame" || statusKind === "pregame") return null;
  if (turnState.viewerIsTurnOwner && normalizeId(statusActivePlayerId) === turnState.viewerPlayerId) {
    return "your-turn";
  }
  if (turnState.viewerActsOutOfTurn) return "your-move";
  return null;
}
