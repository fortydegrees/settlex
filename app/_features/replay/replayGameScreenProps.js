import { getGameLogEntryKey } from "../../../lib/shared/gameText.js";
import { maskGameLogEntries } from "../../../lib/game-runtime/log/gameLogPrivacy.js";

const ignoreReplayMove = () => undefined;

const getReplayLogEntries = (entries, reachedCount, perspectiveId, revealAllHands) => {
  const isFutureRemark = (entry, index) => index >= reachedCount && entry?.type === "table:talk";
  const needsFallbackKey = (entry) => entry && entry.id == null;
  // Gameplay rows can seek forward. Key legacy rows by their full-log index
  // before hiding speech that has not been reached.
  const visibleEntries = entries.some((entry, index) => isFutureRemark(entry, index) || needsFallbackKey(entry))
    ? entries.flatMap((entry, index) => {
        if (isFutureRemark(entry, index)) return [];
        return [needsFallbackKey(entry) ? { ...entry, id: getGameLogEntryKey(entry, index) } : entry];
      })
    : entries;
  return revealAllHands ? visibleEntries : maskGameLogEntries(visibleEntries, perspectiveId);
};

export const READ_ONLY_REPLAY_MOVES = Object.freeze({
  autoStartGame: ignoreReplayMove,
  readyUp: ignoreReplayMove,
  rollDice: ignoreReplayMove,
  endTurn: ignoreReplayMove,
  discardResources: ignoreReplayMove,
  moveRobber: ignoreReplayMove,
  placeRoad: ignoreReplayMove,
  placeSettlement: ignoreReplayMove,
  placeCity: ignoreReplayMove,
  buyDevCard: ignoreReplayMove,
  playDevCardStart: ignoreReplayMove,
  cancelDevCardPlay: ignoreReplayMove,
  setDevCardSelection: ignoreReplayMove,
  confirmDevCardSelection: ignoreReplayMove,
  confirmDevCardPlay: ignoreReplayMove,
  placeRoadFromDevCard: ignoreReplayMove,
  maritimeTrade: ignoreReplayMove,
  resign: ignoreReplayMove,
});

export const buildReplayGameScreenProps = ({
  event,
  logEntries = event?.visibleLogEntries ?? [],
  perspectiveId,
  matchID,
  matchData,
  resultsOpen,
  isComplete = true,
  revealAllHands = true,
}) => ({
  ...event?.state,
  matchID,
  matchData,
  matchMetadata: matchData,
  playerID: perspectiveId,
  credentials: null,
  moves: READ_ONLY_REPLAY_MOVES,
  events: {},
  plugins: event?.state?.plugins ?? {},
  isConnected: true,
  isMultiplayer: false,
  isReplay: true,
  replayRevealAllHands: revealAllHands,
  replayTurn: event?.displayTurn ?? event?.turn ?? null,
  replayResultsOpen: resultsOpen,
  replayCanShowResults: isComplete,
  replayLogEntries: getReplayLogEntries(logEntries, event?.visibleLogEntries?.length ?? 0, perspectiveId, revealAllHands),
  replayActiveLogEntryKey: event?.logEntryKey ?? null,
});
