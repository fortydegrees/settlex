import { applyResourceDistribution, STANDARD_RESOURCES } from "@settlehex/game-core";
import { resolveEffectivePlayerColors } from "../../app/_features/theme/playerColorsInGame.js";
import { DEV_CARD_TEXT } from "../shared/devCardText.js";
import { resolveDefaultGameModeId } from "../shared/gameModes.js";
import { getGameLogEntryKey } from "../shared/gameText.js";
import { getPointBreakdown } from "./getPointBreakdown.js";
import { buildReplayTimeline } from "./replayTimeline.js";
import { buildReplayTurnDisplay } from "./replayTurnDisplay.js";

export { getPointBreakdown } from "./getPointBreakdown.js";

const BUILD_TYPES = new Set(["build:road", "build:settlement", "build:city"]);
const AWARD_NAMES = { longestRoad: "Longest Road", largestArmy: "Largest Army" };
const KEY_MOMENT_LIMIT = 8;

const seatId = (id) => id == null ? null : String(id);
const pointsTotal = (points) => Object.values(points).reduce((total, value) => total + value, 0);
const countValue = (value) => Number.isInteger(value) && value > 0 ? value : 0;

function readArchive(frames) {
  const log = [];
  const endOfTurns = new Map();
  const matchTurn = buildReplayTurnDisplay(frames);

  for (const [frameIndex, { state }] of frames.entries()) {
    const turn = matchTurn(state?.ctx?.turn, state);
    if (turn > 0 && state?.G?.core) endOfTurns.set(turn, state.G.core);
    const entries = state?.G?.gameLog;
    if (!Array.isArray(entries)) continue;
    // Older native archives can contain undo. Keep the surviving log branch.
    if (entries.length < log.length) log.length = entries.length;
    for (let index = log.length; index < entries.length; index += 1) {
      const entry = entries[index];
      log.push({ entry, index, frameIndex, turn: matchTurn(entry.turn, state) ?? turn });
    }
  }
  const finalState = frames.at(-1)?.state;
  return { log, endOfTurns, turns: matchTurn(finalState?.ctx?.turn, finalState) ?? 0 };
}

function buildPlayers(participants, timeline, finalCore, endOfTurns, turns) {
  const seats = timeline.players;
  const preferredColorByPlayerId = Object.fromEntries(participants.map((participant, index) => [
    String(participant.seatId ?? participant.playerId ?? index),
    participant.avatarColorSnapshot ?? participant.color,
  ]));
  const effectiveColors = resolveEffectivePlayerColors({
    playerIds: finalCore?.players ?? seats.map(({ id }) => id),
    preferredColorByPlayerId,
  });

  return seats.map(({ id, name }) => {
    const points = getPointBreakdown(finalCore, id);
    return {
      id, name, color: effectiveColors[id], score: pointsTotal(points), points,
      pointsByTurn: [...endOfTurns.entries()]
        .filter(([turn]) => turn <= turns)
        .sort(([first], [second]) => first - second)
        .map(([turn, core]) => ({ turn, points: pointsTotal(getPointBreakdown(core, id)) })),
      sevensRolled: 0, robbedOnSeven: 0, robbedByKnight: 0,
      discarded: 0, blockedByRobber: 0,
      fromDice: Object.fromEntries(STANDARD_RESOURCES.map((resource) => [resource, 0])),
      fromDiceTotal: 0, devCards: [],
    };
  });
}

function addRobberBlocking(playersById, stateAtRoll, total) {
  const { core, coreTopology, tiles } = stateAtRoll?.G ?? {};
  const board = coreTopology?.tiles ? coreTopology : { tiles };
  if (core?.robberTileId === null) return;
  const tile = board.tiles?.find(({ tile }) => tile.id === core?.robberTileId)?.tile;
  if (tile && (tile.number !== total || !tile.resource)) return;
  const finiteBank = core?.ruleset?.bank?.finite;
  if (!tile?.nodes || !core?.buildingsByNodeId || typeof finiteBank !== "boolean" ||
    (finiteBank && !Array.isArray(core.bank?.resources)) ||
    !core.players?.every((id) => Array.isArray(core.playerStateById?.[id]?.resources))) {
    for (const player of playersById.values()) player.blockedByRobber = null;
    return;
  }
  if (!Object.values(tile.nodes).some((node) => core.buildingsByNodeId[node])) return;

  // Either result can consume the bank and modify hands. Each simulation starts
  // with an independent copy of the position before the archived roll.
  const actual = applyResourceDistribution(structuredClone(core), board, total);
  const unblockedCore = structuredClone(core);
  unblockedCore.robberTileId = null;
  const unblocked = applyResourceDistribution(unblockedCore, board, total);
  if (!actual.ok || !unblocked.ok) return;

  // Removing the robber can create a multi-player shortage, or change which
  // tile supplies one player's limited allocation. Count the net extra cards.
  const extraByPlayer = new Map();
  for (const { resource, playerId } of unblocked.distributions) {
    if (resource === tile.resource) extraByPlayer.set(playerId, (extraByPlayer.get(playerId) ?? 0) + 1);
  }
  for (const { resource, playerId } of actual.distributions) {
    if (resource === tile.resource) extraByPlayer.set(playerId, (extraByPlayer.get(playerId) ?? 0) - 1);
  }
  for (const [playerId, extra] of extraByPlayer) {
    const player = playersById.get(seatId(playerId));
    if (extra > 0 && player?.blockedByRobber != null) player.blockedByRobber += extra;
  }
}

function getDurationMs(match) {
  const duration = Date.parse(match.finishedAt) - Date.parse(match.startedAt);
  return Number.isFinite(duration) && duration >= 0 ? duration : null;
}

// Some imports record an award in the board state but omit the log row.
// Use a surviving move in the same frame, never the turn number alone.
function collectAwardChanges(log, frames) {
  const changes = new Map();
  const recorded = new Set();
  for (const { entry, frameIndex } of log) {
    if (entry.type?.startsWith("award:")) recorded.add(`${frameIndex}:${entry.type}`);
  }
  for (const { entry, frameIndex, index } of log) {
    const kind = entry.type === "dev:play" && entry.data?.cardType === "knight" ? "largestArmy"
      : entry.type === "build:road" || entry.type === "build:settlement" ? "longestRoad" : null;
    if (!kind || recorded.has(`${frameIndex}:award:${kind}`)) continue;
    const owner = `${kind}OwnerId`;
    const before = frames[frameIndex - 1]?.state?.G?.core?.awards;
    const after = seatId(frames[frameIndex].state?.G?.core?.awards?.[owner]);
    if (!before || !after || seatId(before[owner]) === after || seatId(entry.actorId) !== after) continue;
    changes.set(`${frameIndex}:${kind}`, { index, kind });
  }
  return new Map([...changes.values()].map(({ index, kind }) => [index, kind]));
}

// A generic finish can trail the actual build by several non-scoring frames.
// Only recognise it if that build took the verified winner across the target.
function findWinningBuild(log, frames, winnerId, finishReason, turns) {
  if (finishReason !== "Game ended" || winnerId == null) return null;
  const last = log.findLast(({ entry }) => BUILD_TYPES.has(entry.type));
  if (!last || last.turn !== turns || seatId(last.entry.actorId) !== winnerId) return null;
  const core = frames[last.frameIndex].state?.G?.core;
  const before = frames[last.frameIndex - 1]?.state?.G?.core;
  const target = core?.ruleset?.victoryPointsToWin;
  const won = (state) => pointsTotal(getPointBreakdown(state, winnerId)) >= target;
  return before && target > 0 && !won(before) && won(core) && won(frames.at(-1).state?.G?.core)
    ? last.index : null;
}

function selectKeyMoments(moments, decisiveMoment) {
  const winningMove = moments.findLast((moment) => moment.kind === "winningBuild" || moment.kind === "winningPurchase");
  const biggestMonopoly = moments.reduce((best, moment) =>
    moment.kind === "monopoly" && (!best || moment.amount > best.amount) ? moment : best, null);
  const selected = new Set([
    winningMove, decisiveMoment, biggestMonopoly,
    moments.find((moment) => moment.kind === "firstCity"),
    ...Object.keys(AWARD_NAMES).map((kind) => moments.findLast((moment) => moment.kind === kind)),
  ].filter(Boolean));
  for (let index = moments.length - 1; index >= 0 && selected.size < KEY_MOMENT_LIMIT; index -= 1) {
    selected.add(moments[index]);
  }
  return moments.filter((moment) => selected.has(moment));
}

export function deriveMatchStats({ match = {}, participants = [], frames = [], timeline: suppliedTimeline } = {}) {
  const timeline = suppliedTimeline ?? buildReplayTimeline({ frames, participants });
  const { log, endOfTurns, turns } = readArchive(frames);
  const finalState = frames.at(-1)?.state;
  const finalCore = finalState?.G?.core;
  const gameOverRow = log.findLast(({ entry }) => entry.type === "game:over");
  const gameOver = finalCore?.gameOver ?? finalState?.ctx?.gameover ?? gameOverRow?.entry.data;
  const winnerId = seatId(match.winnerSeatId ?? gameOver?.winnerId);
  const finishReason = gameOver?.reason ?? null;
  const winningFrame = gameOverRow?.frameIndex ?? (gameOver ? frames.findIndex(({ state }) => state?.G?.core?.gameOver || state?.ctx?.gameover) : -1);
  const players = buildPlayers(participants, timeline, finalCore, endOfTurns, turns);
  const playersById = new Map(players.map((player) => [player.id, player]));
  const rolls = Array(13).fill(0);
  const moments = [];
  const awardChanges = collectAwardChanges(log, frames);
  const winningBuild = findWinningBuild(log, frames, winnerId, finishReason, turns);
  const awardHistory = { longestRoad: new Set(), largestArmy: new Set() };
  let firstCity = false;
  let robberTrigger = null;
  let robberMove = null;
  let productionFrame = null;

  for (const { entry, index, frameIndex, turn } of log) {
    const { type, data = {} } = entry;
    const player = playersById.get(seatId(entry.actorId));
    const cursor = timeline.logEventIndexByKey?.[getGameLogEntryKey(entry, index)];
    const indexedEvent = timeline.events?.[cursor];
    const event = indexedEvent?.frameIndex === frames[frameIndex]?.index ? indexedEvent : null;
    const eventIndex = event?.eventIndex ?? null;
    const addMoment = (kind, description, details = {}) => {
      if (!player || !event || turn == null) return;
      moments.push({ kind, playerId: player.id, turn, eventIndex, description, title: `${player.name} ${description}`, ...details });
    };

    const award = awardChanges.get(index) ?? (type === "award:longestRoad" || type === "award:largestArmy"
      ? type.slice("award:".length) : null);
    if (award && player && seatId(data.previousOwnerId) !== player.id) {
      const regained = awardHistory[award].has(player.id);
      awardHistory[award].add(player.id);
      addMoment(award, `${regained ? "regained" : "claimed"} ${AWARD_NAMES[award]}`, { regained });
    }

    if (type === "roll") {
      const total = data.total ?? (Array.isArray(data.dice) ? data.dice[0] + data.dice[1] : null);
      robberTrigger = total === 7 && player ? { playerId: player.id, kind: "seven" } : null;
      robberMove = null;
      productionFrame = null;
      if (!Number.isInteger(total) || total < 2 || total > 12) continue;
      rolls[total] += 1;
      if (total === 7) {
        if (player) player.sevensRolled += 1;
      } else {
        productionFrame = frameIndex;
        addRobberBlocking(playersById, frames[frameIndex - 1]?.state, total);
      }
    } else if (type === "resource:gain" && player && frameIndex === productionFrame) {
      for (const resource of STANDARD_RESOURCES) {
        const count = countValue(data.resources?.[resource]);
        player.fromDice[resource] += count;
        player.fromDiceTotal += count;
      }
    } else if (type === "turn:end" || type === "robber:skip") {
      robberTrigger = null;
      robberMove = null;
    } else if (type === "discard" && player) {
      player.discarded += Object.values(data.resources ?? {}).reduce((total, count) => total + countValue(count), 0);
    } else if (type === "robber:move") {
      robberMove = robberTrigger?.playerId === player?.id ? robberTrigger : null;
      robberTrigger = null;
    } else if (type === "robber:steal") {
      const victim = playersById.get(seatId(data.victimId));
      if (victim && player && robberMove?.playerId === player.id) {
        if (robberMove.kind === "seven") victim.robbedOnSeven += 1;
        if (robberMove.kind === "knight") victim.robbedByKnight += 1;
      }
      robberMove = null;
    } else if (type === "dev:buy" && player) {
      const recovered = event?.visibleLogEntries?.[index]?.data?.cardType;
      const cardType = data.cardType ?? recovered;
      const knownCard = Object.hasOwn(DEV_CARD_TEXT, cardType);
      player.devCards.push({ turn, eventIndex, cardType: knownCard ? cardType : null, held: knownCard ? true : null });
      if (finishReason === "victoryPoints" && player.id === winnerId && frameIndex === winningFrame && cardType === "victoryPoint") {
        addMoment("winningPurchase", "drew the winning VP card", { cardType });
      }
    } else if (type === "dev:play" && player) {
      const purchase = player.devCards.find((card) => card.cardType === data.cardType && card.held && card.turn < turn);
      if (purchase) purchase.held = false;
      productionFrame = null;
      if (data.cardType === "knight") {
        robberTrigger = { playerId: player.id, kind: "knight" };
        robberMove = null;
      }
    } else if (type === "dev:monopolyResult") {
      const amount = countValue(data.amountStolen);
      if (amount > 0) addMoment("monopoly", `took ${amount} ${String(data.resource ?? "cards").toLowerCase()} with Monopoly`, { amount, resource: data.resource });
    } else if (BUILD_TYPES.has(type)) {
      const pieceType = type.slice("build:".length);
      if (index === winningBuild || (finishReason === "victoryPoints" && player?.id === winnerId && frameIndex === winningFrame)) {
        addMoment("winningBuild", `built the winning ${pieceType}`, { pieceType });
      } else if (pieceType === "city" && !firstCity) {
        addMoment("firstCity", "built the first city", { pieceType });
      }
      if (pieceType === "city") firstCity = true;
      productionFrame = null;
    }
  }

  const finishingMoment = moments.findLast(({ kind }) => kind === "winningBuild" || kind === "winningPurchase");
  const finalAward = moments.findLast((moment) => moment.playerId === winnerId && Object.hasOwn(AWARD_NAMES, moment.kind) &&
    seatId(finalCore?.awards?.[`${moment.kind}OwnerId`]) === winnerId);
  const decisiveMoment = finishReason === "victoryPoints" ?
    (finalAward?.regained || finalAward?.turn === turns ? finalAward : finishingMoment ?? finalAward) ?? null : null;
  const rollCount = rolls.reduce((total, count) => total + count, 0);
  const dice = rolls.slice(2).map((count, index) => {
    const total = index + 2;
    return { total, count, expected: rollCount * (6 - Math.abs(7 - total)) / 36 };
  });
  const mode = match.mode ?? match.modeId ?? finalState?.G?.modeId ??
    ([2, 3, 4].includes(players.length) ? resolveDefaultGameModeId(players.length) : null);

  return {
    turns, players, dice, decisiveMoment, winnerId, finishReason, mode,
    durationMs: getDurationMs(match), endedAt: match.finishedAt ?? null,
    keyMoments: selectKeyMoments(moments, decisiveMoment),
  };
}
