import { exportSettleHexNotationArchive } from "@settlehex/game-core";
import { buildReplayFrames } from "../../../lib/server/replays/buildReplayFrames.js";
import { buildNotationReplayFile } from "../../../lib/replays/notationReplay.js";
import { ANALYSIS_FORMAT, ANALYSIS_VERSION, mapBoardIds } from "../../../lib/replays/replayAnalysis.js";

// Post-game SettleGraph analysis of an archived match, for the replay's
// analysis board. For every player decision it stores the bot's read of the
// position (side to move), its top choices, the probability it gives each
// settlement spot and robber tile, and where the move actually played ranked.
//
// Runs on the full native frames rebuilt from the archive, because the worker
// needs complete snapshots. Each position also carries its notation frame, and
// the analysis maps the board's node ids to the notation replay's, so the
// compact replay players actually see can find and draw it.

const TOP_CHOICES = 5;
// Moves that are not decisions about the game.
const NOT_DECISIONS = new Set(["readyUp", "autoBot", "autoResolveDevCard", "setDevCardSelection"]);

const round = (value, places) => {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
};

// Key order and number/string spelling differ between the worker's plans and
// logged client moves; compare a canonical form.
const canonical = (value) => {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])]));
  }
  return typeof value === "number" ? String(value) : value;
};
const sameMove = (planned, payload) =>
  planned?.move === payload?.type &&
  JSON.stringify(canonical(planned.args ?? [])) === JSON.stringify(canonical(payload.args ?? []));

const playedPayload = (frames, index) => {
  const payload = frames[index]?.logEntry?.action?.payload;
  // The interactive picker also supplies the turn that its confirmation belongs to.
  if (payload?.type === "confirmDevCardSelection") {
    return { ...payload, type: "confirmDevCardPlay", args: payload.args.slice(1) };
  }
  return payload;
};

// A plan can take several website moves (a development card is started, then
// confirmed). It was played if the next moves match it step for step.
function planLength(plannedMoves, frames, frameIndex, seat) {
  if (!Array.isArray(plannedMoves) || plannedMoves.length === 0) return 0;
  let cursor = frameIndex;
  for (const planned of plannedMoves) {
    cursor += 1;
    while (playedPayload(frames, cursor)?.type === "setDevCardSelection") cursor += 1;
    const payload = playedPayload(frames, cursor);
    if (String(payload?.playerID) !== seat || !sameMove(planned, payload)) return 0;
  }
  return cursor - frameIndex;
}

function notationReplay(archive, frames) {
  try {
    const { record, checkpoints } = exportSettleHexNotationArchive(archive, () => frames);
    const board = mapBoardIds(frames[0].state, buildNotationReplayFile(record).frames[0].state);
    if (!board) return null;
    return { logicalByFrame: checkpoints.map(({ logicalCount }) => logicalCount), board };
  } catch {
    // No compact replay for this game: legacy frames only.
    return null;
  }
}

function summarise(result, frames, frameIndex, seat, logical) {
  const actions = Array.isArray(result?.actions) ? result.actions : [];
  let played = null;
  let playedLength = 1;
  for (const [index, action] of actions.entries()) {
    const length = planLength(action.plannedMoves, frames, frameIndex, seat);
    if (length) {
      played = { rank: index + 1, p: round(action.probability, 4) };
      playedLength = length;
      break;
    }
  }
  const spots = {};
  const tiles = {};
  for (const { probability, plannedMoves } of actions) {
    if (plannedMoves?.length !== 1) continue;
    const [{ move, args }] = plannedMoves;
    if (move === "placeSettlement") spots[args[0]] = round(probability, 4);
    if (move === "moveRobber") tiles[args[0]] = round(probability, 4);
  }
  return {
    position: {
      frame: frameIndex,
      logical,
      seat,
      value: round(result.value, 3),
      legal: result.legalActionCount,
      top: actions.slice(0, TOP_CHOICES).map(({ probability, plannedMoves }) => ({
        p: round(probability, 4),
        moves: plannedMoves,
      })),
      played,
      ...(Object.keys(spots).length ? { spots } : {}),
      ...(Object.keys(tiles).length ? { tiles } : {}),
    },
    playedLength,
  };
}

/**
 * @param {{ archive: { initialState: object, log: object[], finalState?: object|null },
 *   analyse: (request: { playerId: string, state: object }) => Promise<object>,
 *   model: { sha256: string, checkpoint?: string } }} options
 */
export async function analyseArchivedGame({ archive, analyse, model }) {
  const frames = buildReplayFrames({ ...archive, readOnly: true });
  if (frames.length < 2) throw new Error("Archive has no moves to analyse");
  const notation = notationReplay(archive, frames);
  const logicalByFrame = notation?.logicalByFrame ?? null;
  const positions = [];
  let skipped = 0;

  for (let frameIndex = 0; frameIndex < frames.length - 1; ) {
    const payload = playedPayload(frames, frameIndex + 1);
    const seat = payload?.playerID == null ? null : String(payload.playerID);
    if (!seat || NOT_DECISIONS.has(payload.type)) {
      frameIndex += 1;
      continue;
    }
    let result;
    try {
      result = await analyse({ playerId: seat, state: frames[frameIndex].state });
    } catch {
      // The worker refuses positions it cannot read (unsupported stages or
      // boards). Keep the rest of the game.
      skipped += 1;
      frameIndex += 1;
      continue;
    }
    const logical = logicalByFrame ? logicalByFrame[frameIndex] ?? null : null;
    const { position, playedLength } = summarise(result, frames, frameIndex, seat, logical);
    positions.push(position);
    // The later steps of a played multi-move plan are the same decision.
    frameIndex += playedLength;
  }

  return {
    format: ANALYSIS_FORMAT,
    version: ANALYSIS_VERSION,
    model: { sha256: model.sha256, ...(model.checkpoint ? { checkpoint: model.checkpoint } : {}) },
    perspective: "side-to-move",
    ...(notation ? { notationBoard: notation.board } : {}),
    positions,
    skipped,
  };
}
