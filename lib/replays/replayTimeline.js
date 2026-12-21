import { getPublicVictoryPoints } from "@settlehex/game-core";
import { maskGameLogEntries } from "../game-runtime/log/gameLogPrivacy.js";
import {
  formatLogEntryText,
  getGameLogEntryKey,
} from "../shared/gameText.js";
import { buildReplayPurchaseDetails } from "./replayPurchaseDetails.js";
import { buildReplayTurnDisplay } from "./replayTurnDisplay.js";

const RAW_ACTION_LABELS = {
  autoRoll: "Rolled dice",
  buyDevCard: "Bought a development card",
  discardResources: "Discarded resources",
  endTurn: "Ended turn",
  maritimeTrade: "Made a maritime trade",
  moveRobber: "Moved the robber",
  placeCity: "Placed a city",
  placeRoad: "Placed a road",
  placeRoadFromDevCard: "Placed a road",
  placeSettlement: "Placed a settlement",
  playDevCard: "Played a development card",
  playDevCardStart: "Played a development card",
  resign: "Resigned",
  rollDice: "Rolled dice",
  stealResource: "Stole a card",
};

const getStateTurn = (state) => {
  const ctxTurn = Number(state?.ctx?.turn);
  if (Number.isFinite(ctxTurn)) return ctxTurn;

  const coreTurn = Number(state?.G?.core?.turn);
  return Number.isFinite(coreTurn) ? coreTurn : null;
};

const getEntryTurn = (entry, state) => {
  const entryTurn = entry?.turn == null ? NaN : Number(entry.turn);
  return Number.isFinite(entryTurn) ? entryTurn : getStateTurn(state);
};

const getRawActionLabel = (frame) => {
  const action = frame?.logEntry?.action;
  const moveType = action?.payload?.type;
  if (moveType && RAW_ACTION_LABELS[moveType]) {
    return RAW_ACTION_LABELS[moveType];
  }
  return "Game updated";
};

const getPlayerId = (participant, index) =>
  String(participant?.seatId ?? participant?.playerId ?? index);

const buildPlayerData = (participants = []) => {
  const players = participants.map((participant, index) => {
    const id = getPlayerId(participant, index);
    return {
      id,
      name: participant?.usernameSnapshot ?? participant?.name ?? `Player ${id}`,
      color:
        participant?.avatarColorSnapshot ?? participant?.color ?? "slate",
      emoji: participant?.avatarEmojiSnapshot ?? participant?.emoji ?? null,
    };
  });

  const playerMap = Object.fromEntries(
    players.map((player) => [
      player.id,
      {
        name: player.name,
        color: player.color,
        emoji: player.emoji,
      },
    ])
  );

  return { players, playerMap };
};

const readScores = ({ state, players, getVictoryPointsForState }) => {
  const scoresByPlayerId = {};

  for (const player of players) {
    try {
      const score = getVictoryPointsForState(state, player.id);
      if (Number.isFinite(score)) {
        scoresByPlayerId[player.id] = score;
      }
    } catch {
      // Old or partial archives may not contain enough state to calculate VP.
    }
  }

  return scoresByPlayerId;
};

export const clampReplayEventIndex = (eventIndex, eventCount) =>
  Math.min(Math.max(Number(eventIndex) || 0, 0), Math.max(eventCount - 1, 0));

export const buildReplayTimeline = ({
  frames = [],
  participants = [],
  logOnly = false,
  getVictoryPointsForState = (state, playerId) =>
    getPublicVictoryPoints(state?.G?.core, playerId),
} = {}) => {
  const safeFrames = Array.isArray(frames) ? frames : [];
  const withPurchaseDetails = buildReplayPurchaseDetails(safeFrames);
  const displayTurnFor = buildReplayTurnDisplay(safeFrames);
  const { players, playerMap } = buildPlayerData(participants);
  if (safeFrames.length > 0 && safeFrames.every((frame) => frame.annotation)) {
    const logEventIndexByKey = {};
    let seenLogCount = 0;
    const events = [];
    // Observation captures also contain controller decisions, timer ticks and
    // legal-move refreshes. Diagnostics can still inspect every raw position.
    const useLog = logOnly && safeFrames.some(frame => frame.state?.G?.gameLog?.length);
    for (const frame of safeFrames) {
      const gameLog = frame.state?.G?.gameLog ?? [];
      if (useLog && events.length && !gameLog.slice(seenLogCount).some(entry => entry.type !== "turn:end")) {
        // Some captures end with a terminal state but no final log entry.
        const terminal = frame.state?.ctx?.gameover || frame.state?.G?.core?.gameOver;
        const previous = events.at(-1).state;
        if (!terminal || previous?.ctx?.gameover || previous?.G?.core?.gameOver) continue;
      }
      const visibleLogEntries = withPurchaseDetails(gameLog);
      const eventIndex = events.length;
      const added = visibleLogEntries.slice(seenLogCount);
      for (let i = seenLogCount; i < visibleLogEntries.length; i++) {
        logEventIndexByKey[getGameLogEntryKey(visibleLogEntries[i], i)] = eventIndex;
      }
      seenLogCount = visibleLogEntries.length;
      const last = added.findLast((entry) => formatLogEntryText(entry, playerMap)) ?? null;
      const turn = getStateTurn(frame.state);
      events.push({
        eventIndex, frameIndex: frame.index, label: frame.annotation.label,
        // The summary describes the primary action; the highlight marks the
        // final consequence reached at this position (which may have another actor).
        turn, displayTurn: displayTurnFor(turn, frame.state),
        logEntry: added.find((entry) => entry.type !== "turn:end") ?? added[0] ?? null,
        logEntryKey: last ? getGameLogEntryKey(last, visibleLogEntries.lastIndexOf(last)) : null,
        visibleLogEntries, state: frame.state, annotation: frame.annotation,
      });
    }
    const turnStarts = [];
    for (const event of events) {
      if (event.turn != null && turnStarts.at(-1)?.turn !== event.turn) {
        turnStarts.push({ turn: event.turn, eventIndex: event.eventIndex });
      }
    }
    return {
      events, players, playerMap, turnStarts,
      scoreSeries: events.map((event) => ({
        eventIndex: event.eventIndex, turn: event.turn,
        scoresByPlayerId: readScores({ state: event.state, players, getVictoryPointsForState }),
      })),
      logEventIndexByKey,
    };
  }
  const firstFrame = safeFrames[0] ?? null;
  const firstState = firstFrame?.state ?? null;
  const initialTurn = getStateTurn(firstState);
  const events = [
    {
      eventIndex: 0,
      frameIndex: firstFrame?.index ?? 0,
      label: "Initial setup",
      turn: initialTurn,
      displayTurn: displayTurnFor(initialTurn, firstState),
      logEntry: null,
      logEntryKey: null,
      visibleLogEntries: [],
      state: firstState,
    },
  ];
  const logEventIndexByKey = {};
  const pendingDisplayLogKeys = [];
  let seenLogCount = 0;

  for (const frame of safeFrames) {
    const gameLog = Array.isArray(frame?.state?.G?.gameLog)
      ? withPurchaseDetails(frame.state.G.gameLog)
      : [];
    const firstNewEntryIndex = Math.min(seenLogCount, gameLog.length);
    const firstEventIndexForFrame = events.length;

    for (let logIndex = firstNewEntryIndex; logIndex < gameLog.length; logIndex += 1) {
      const entry = gameLog[logIndex];
      const entryKey = getGameLogEntryKey(entry, logIndex);
      const label = formatLogEntryText(maskGameLogEntries([entry], null)[0], playerMap);

      if (!label) {
        pendingDisplayLogKeys.push(entryKey);
        continue;
      }

      // Speech is published with the move. Add it to that position's last
      // visible consequence without adding another step on the same board.
      if (entry.type === "table:talk" && events.length > firstEventIndexForFrame) {
        const event = events.at(-1);
        for (const pendingKey of pendingDisplayLogKeys.splice(0)) {
          logEventIndexByKey[pendingKey] = event.eventIndex;
        }
        logEventIndexByKey[entryKey] = event.eventIndex;
        event.visibleLogEntries = gameLog.slice(0, logIndex + 1);
        continue;
      }

      const eventIndex = events.length;
      for (const pendingKey of pendingDisplayLogKeys.splice(0)) {
        logEventIndexByKey[pendingKey] = eventIndex;
      }
      logEventIndexByKey[entryKey] = eventIndex;
      const turn = getEntryTurn(entry, frame?.state);
      events.push({
        eventIndex,
        frameIndex: frame?.index ?? 0,
        label,
        turn,
        displayTurn: displayTurnFor(turn, frame?.state),
        logEntry: entry,
        logEntryKey: entryKey,
        visibleLogEntries: gameLog.slice(0, logIndex + 1),
        state: frame?.state ?? null,
      });
    }

    seenLogCount = Math.max(seenLogCount, gameLog.length);
  }

  if (events.length === 1) {
    for (const frame of safeFrames.slice(1)) {
      const turn = getStateTurn(frame?.state);
      events.push({
        eventIndex: events.length,
        frameIndex: frame?.index ?? events.length,
        label: getRawActionLabel(frame),
        turn,
        displayTurn: displayTurnFor(turn, frame?.state),
        logEntry: null,
        logEntryKey: null,
        visibleLogEntries: [],
        state: frame?.state ?? null,
      });
    }
  }

  // Some older archives record the terminal state without adding a public log row.
  const finalFrame = safeFrames.at(-1);
  const isFinished = (state) => Boolean(state?.ctx?.gameover || state?.G?.core?.gameOver);
  if (isFinished(finalFrame?.state) && !isFinished(events.at(-1)?.state)) {
    const turn = getStateTurn(finalFrame.state);
    events.push({
      eventIndex: events.length,
      frameIndex: finalFrame.index,
      label: "Match finished",
      turn,
      displayTurn: displayTurnFor(turn, finalFrame.state),
      logEntry: null,
      logEntryKey: null,
      visibleLogEntries: withPurchaseDetails(finalFrame.state.G?.gameLog ?? []),
      state: finalFrame.state,
    });
  }

  const finalEventIndex = events.length - 1;
  for (const pendingKey of pendingDisplayLogKeys) {
    logEventIndexByKey[pendingKey] = finalEventIndex;
  }

  const turnStarts = [];
  for (const event of events) {
    if (event.turn == null) continue;
    if (turnStarts.at(-1)?.turn === event.turn) continue;
    turnStarts.push({ turn: event.turn, eventIndex: event.eventIndex });
  }

  const scoreSeries = events.map((event) => ({
    eventIndex: event.eventIndex,
    turn: event.turn,
    scoresByPlayerId: readScores({
      state: event.state,
      players,
      getVictoryPointsForState,
    }),
  }));

  return {
    events,
    players,
    playerMap,
    turnStarts,
    scoreSeries,
    logEventIndexByKey,
  };
};

export const getPreviousTurnEventIndex = (
  currentEventIndex,
  turnStarts = []
) => {
  const earlierOrCurrent = turnStarts.filter(
    (marker) => marker.eventIndex <= currentEventIndex
  );
  const currentTurnStart = earlierOrCurrent.at(-1);
  if (!currentTurnStart) return 0;
  if (currentTurnStart.eventIndex < currentEventIndex) {
    return currentTurnStart.eventIndex;
  }
  return earlierOrCurrent.at(-2)?.eventIndex ?? 0;
};

export const getNextTurnEventIndex = (
  currentEventIndex,
  turnStarts = [],
  finalEventIndex = 0
) =>
  turnStarts.find((marker) => marker.eventIndex > currentEventIndex)
    ?.eventIndex ?? finalEventIndex;
