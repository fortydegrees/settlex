import { getVictoryPoints } from "@settlehex/game-core";

// The few facts a finished-games list shows, worked out once from the final
// state when the archiver writes the game (summary_json.gameFacts), so a
// history page never reads the full final state. Archives from before this
// have no facts; profileGames.js reads those from the replay row instead.

export const GAME_FACTS_VERSION = 1;

const toInt = (value) => {
  if (value == null || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : null;
};

const parseJson = (value) => {
  if (typeof value !== "string") return value ?? null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
};

// The engine's own scoring, over the archived final core, so the number
// matches the result card. Hidden VP cards are public once the game is over.
export const scoreFromArchivedCore = ({ buildings, playerStates, awards }, seatId) => {
  if (seatId == null) return null;
  const core = {
    buildingsByNodeId: parseJson(buildings),
    playerStateById: parseJson(playerStates),
    awards: parseJson(awards),
  };
  if (!core.buildingsByNodeId || !core.playerStateById?.[String(seatId)] || !core.awards) return null;
  try {
    return getVictoryPoints(core, String(seatId));
  } catch {
    return null;
  }
};

// Matches the replay's "Turn N": boardgame.io counts placement turns, normal
// play starts at 1. A game that ended during placement has 0 turns.
export const mainPlayTurns = ({ finalTurn, firstMainTurn }) => {
  const last = toInt(finalTurn);
  const first = toInt(firstMainTurn);
  if (last == null) return null;
  if (first == null) return 0;
  return Math.max(0, last - first + 1);
};

const firstMainTurnOf = (gameLog) => {
  if (!Array.isArray(gameLog)) return null;
  let first = null;
  for (const entry of gameLog) {
    const turn = entry?.phase === "main" ? toInt(entry.turn) : null;
    if (turn != null && (first == null || turn < first)) first = turn;
  }
  return first;
};

// { version, stage, turns, endReason, scores: { [seatId]: points } } from a
// boardgame.io state ({ G, ctx }). `stage` is the phase the game ended in
// ("preGame" when someone forfeited before play began). Never throws: a
// state it can't read gives null fields, and an archive is never held up.
export const archivedGameFacts = (state) => {
  const core = state?.G?.core ?? null;
  const ctx = state?.ctx ?? null;
  const scores = {};
  for (const seatId of Object.keys(core?.playerStateById ?? {})) {
    scores[seatId] = scoreFromArchivedCore(
      { buildings: core.buildingsByNodeId, playerStates: core.playerStateById, awards: core.awards },
      seatId
    );
  }
  return {
    version: GAME_FACTS_VERSION,
    stage: typeof ctx?.phase === "string" ? ctx.phase : null,
    turns: mainPlayTurns({ finalTurn: ctx?.turn, firstMainTurn: firstMainTurnOf(state?.G?.gameLog) }),
    endReason: typeof core?.gameOver?.reason === "string" ? core.gameOver.reason : null,
    scores,
  };
};
