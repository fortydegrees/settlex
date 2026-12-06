import {
  getStagePlayers,
  getStageTimeoutMove,
  getStageTimeoutMs,
  getTurnTimerMs,
  isBotActionStage,
  resolveTurnTimerPreset,
  resolveStageKey
} from "../stagePolicy.js";

const LLM_MIN_STAGE_TIMER_MS = 30000;
const TURN_TIMEOUT_MOVES = {
  "main:postRoll": "autoEndTurn",
  "main:roadBuilding": getStageTimeoutMove("main:roadBuilding"),
  "main:devCardChoice": getStageTimeoutMove("main:devCardChoice"),
};
const TURN_BONUS_MS = 10000;
const TURN_BONUS_CAP_MS = 30000;

const TURN_BONUS_MOVES = new Set([
  "maritimeTrade",
  "placeRoad",
  "placeSettlement",
  "placeCity",
  "buyDevCard"
]);

const isResolvedState = (state) =>
  Boolean(state?.ctx?.gameover || state?.G?.core?.gameOver);

const getStageProgressKey = (state, stageKey) => {
  if (stageKey === "main:roadBuilding") {
    // A placement re-arms the same budget, even when it has reached zero.
    return `${stageKey}:${state?.G?.devCardPlay?.pendingRoads ?? 0}`;
  }
  return stageKey;
};

export class TimerManager {
  constructor({ dispatch, isBotPlayer, isLlmPlayer = () => false, botMoveDelayMs = 400 }) {
    this.dispatch = dispatch;
    this.isLlmPlayer = isLlmPlayer;
    this.isBotPlayer = typeof isBotPlayer === "function" ? isBotPlayer : null;
    this.botMoveDelayMs = botMoveDelayMs;
    this.matches = new Map();
  }

  onState(matchID, state, deltalog) {
    const prev = this.matches.get(matchID) ?? {};
    // A delayed update must not put an active turn back into an earlier stage.
    if (state._stateID < prev.stateID) return;
    prev.stateID = state._stateID ?? prev.stateID;

    const stageKey = this.getStageKey(state);
    const participants = getStagePlayers(state, stageKey);
    // A pending discard can pass from a human to the LLM in the same stage.
    // In that case each needs their own decision window.
    const hasLlmDiscard = stageKey === "main:robberDiscard" && participants.some(
      (playerID) => this.isLlmPlayer({ matchID, playerID })
    );
    const stagePlayers = hasLlmDiscard ? participants.slice(0, 1) : participants;
    const isLlmDecision = stagePlayers.length > 0 && this.isLlmPlayer({ matchID, playerID: stagePlayers[0] });
    const stageProgressKey = hasLlmDiscard
      ? `${stageKey}:${stagePlayers[0]}`
      : getStageProgressKey(state, stageKey);
    const turnNumber = state.ctx.turn;
    const bonusMs = this.getTurnBonusMs(deltalog);
    const turnTimeoutMove = TURN_TIMEOUT_MOVES[stageKey];

    if (isResolvedState(state)) {
      if (prev.stageTimeoutId) {
        clearTimeout(prev.stageTimeoutId);
        prev.stageTimeoutId = undefined;
      }
      if (prev.turnTimeoutId) {
        clearTimeout(prev.turnTimeoutId);
        prev.turnTimeoutId = undefined;
      }
      this.clearAllBotDispatches(prev);
      prev.stageStartedAtMs = undefined;
      prev.stageDurationMs = undefined;
      prev.turnStartedAtMs = undefined;
      prev.turnRemainingMs = null;
      prev.turnBonusMs = 0;
      prev.devCardBonusApplied = false;
      prev.stageKey = stageKey;
      prev.stageProgressKey = stageProgressKey;
      prev.turnNumber = turnNumber;
      this.matches.set(matchID, prev);
      return;
    }

    this.scheduleBotAction(matchID, state, prev, stageKey);

    if (
      prev.stageProgressKey === stageProgressKey &&
      prev.turnNumber === turnNumber
    ) {
      if (bonusMs > 0 && prev.turnRemainingMs != null) {
        if (prev.turnTimeoutId) {
          this.pauseTurnTimer(prev);
        }
        this.applyTurnBonus(prev, bonusMs);
        if (turnTimeoutMove) {
          this.startTurnTimer(matchID, state, prev, turnTimeoutMove);
        }
      }
      this.matches.set(matchID, prev);
      return;
    }

    if (prev.stageTimeoutId) {
      clearTimeout(prev.stageTimeoutId);
      prev.stageTimeoutId = undefined;
    }
    prev.stageStartedAtMs = undefined;
    prev.stageDurationMs = undefined;

    const timerPreset = resolveTurnTimerPreset(state);
    prev.turnTimerMs = getTurnTimerMs(timerPreset);
    const normalTimeout = getStageTimeoutMs(stageKey, timerPreset);
    const stageTimeoutMs = isLlmDecision && normalTimeout
      ? Math.max(normalTimeout, LLM_MIN_STAGE_TIMER_MS)
      : normalTimeout;
    const turnChanged = prev.turnNumber !== undefined && prev.turnNumber !== turnNumber;

    this.pauseTurnTimer(prev);
    if (turnChanged) {
      this.resetTurnTimer(prev);
    }

    if (stageTimeoutMs && stagePlayers.length > 0) {
      const move = getStageTimeoutMove(stageKey);
      prev.stageStartedAtMs = Date.now();
      prev.stageDurationMs = stageTimeoutMs;
      prev.stageTimeoutId = setTimeout(() => {
        const dispatchStage = async () => {
          for (const playerID of stagePlayers) {
            await this.dispatch({ matchID, move, playerID });
          }
        };
        void dispatchStage();
      }, stageTimeoutMs);
    } else {
      prev.stageStartedAtMs = undefined;
      prev.stageDurationMs = undefined;
    }

    if (turnTimeoutMove && prev.turnTimerMs != null) {
      if (prev.turnRemainingMs == null) {
        prev.turnRemainingMs = prev.turnTimerMs;
      }
      const playingDevCard = stageKey === "main:roadBuilding" || stageKey === "main:devCardChoice";
      if (playingDevCard && !prev.devCardBonusApplied) {
        // The committed card gets its full ten seconds even if earlier actions
        // exhausted the bonus cap. Subsequent ordinary bonuses still use the cap.
        prev.turnRemainingMs += TURN_BONUS_MS;
        prev.turnBonusMs = (prev.turnBonusMs ?? 0) + TURN_BONUS_MS;
        prev.devCardBonusApplied = true;
      }
    }

    if (!turnChanged && bonusMs > 0 && prev.turnRemainingMs != null) {
      this.applyTurnBonus(prev, bonusMs);
    }

    if (turnTimeoutMove && prev.turnRemainingMs != null) {
      this.startTurnTimer(matchID, state, prev, turnTimeoutMove);
    }

    prev.stageKey = stageKey;
    prev.stageProgressKey = stageProgressKey;
    prev.turnNumber = turnNumber;
    this.matches.set(matchID, prev);
  }

  startTurnTimer(matchID, state, record, move) {
    if (record.turnTimeoutId) {
      clearTimeout(record.turnTimeoutId);
    }
    record.turnStartedAtMs = Date.now();
    const playerID = state.ctx.currentPlayer;
    const timeoutId = setTimeout(async () => {
      // Resolving an expired card can schedule the next move as soon as
      // state is published. Wait for dispatch to finish persisting that state.
      if (record.turnTimeoutDispatch) await record.turnTimeoutDispatch;
      if (record.turnTimeoutId !== timeoutId || this.matches.get(matchID) !== record) return;
      const pending = this.dispatch({ matchID, move, playerID });
      record.turnTimeoutDispatch = pending;
      try {
        await pending;
      } finally {
        record.turnTimeoutDispatch = undefined;
      }
    }, record.turnRemainingMs);
    record.turnTimeoutId = timeoutId;
  }

  pauseTurnTimer(record) {
    if (!record.turnTimeoutId) return;
    clearTimeout(record.turnTimeoutId);
    record.turnTimeoutId = undefined;
    const elapsed = Math.max(0, Date.now() - record.turnStartedAtMs);
    record.turnRemainingMs = Math.max(0, record.turnRemainingMs - elapsed);
    record.turnStartedAtMs = undefined;
  }

  resetTurnTimer(record) {
    if (record.turnTimeoutId) {
      clearTimeout(record.turnTimeoutId);
      record.turnTimeoutId = undefined;
    }
    record.turnRemainingMs = record.turnTimerMs ?? null;
    record.turnStartedAtMs = undefined;
    record.turnBonusMs = 0;
    record.devCardBonusApplied = false;
  }

  applyTurnBonus(record, bonusMs) {
    if (record.turnRemainingMs == null) return;
    if (record.turnBonusMs == null) {
      record.turnBonusMs = 0;
    }
    const remainingCap = Math.max(0, TURN_BONUS_CAP_MS - record.turnBonusMs);
    const applied = Math.min(remainingCap, bonusMs);
    if (applied <= 0) return;
    record.turnRemainingMs += applied;
    record.turnBonusMs += applied;
  }

  getTurnBonusMs(deltalog) {
    if (!Array.isArray(deltalog)) return 0;
    const count = deltalog.filter((entry) => {
      if (entry?.action?.type !== "MAKE_MOVE") return false;
      const { type, args } = entry.action.payload ?? {};
      if (type === "playDevCardStart") return args?.[0] === "knight";
      return TURN_BONUS_MOVES.has(type);
    }).length;
    return count * TURN_BONUS_MS;
  }

  getTurnRemaining(matchID) {
    return this.matches.get(matchID)?.turnRemainingMs ?? null;
  }

  deleteMatch(matchID) {
    const key = String(matchID);
    const record = this.matches.get(key);
    if (!record) return;

    if (record.stageTimeoutId) {
      clearTimeout(record.stageTimeoutId);
    }
    if (record.turnTimeoutId) {
      clearTimeout(record.turnTimeoutId);
    }
    this.clearAllBotDispatches(record);
    this.matches.delete(key);
  }

  getStageRemainingMs(record) {
    if (!record.stageStartedAtMs || !record.stageDurationMs) return null;
    if (Date.now() < record.stageStartedAtMs) {
      return record.stageDurationMs;
    }
    const elapsed = Date.now() - record.stageStartedAtMs;
    return Math.max(0, record.stageDurationMs - elapsed);
  }

  getTurnRemainingMs(record) {
    if (record.turnRemainingMs == null) return null;
    if (!record.turnTimeoutId || !record.turnStartedAtMs) {
      return record.turnRemainingMs;
    }
    if (Date.now() < record.turnStartedAtMs) {
      return record.turnRemainingMs;
    }
    const elapsed = Date.now() - record.turnStartedAtMs;
    return Math.max(0, record.turnRemainingMs - elapsed);
  }

  getTimerSnapshot(matchID, state) {
    let record = this.matches.get(matchID);
    if (!record && state) {
      this.onState(matchID, state);
      record = this.matches.get(matchID);
    }
    if (!record) return null;
    const stageRemainingMs = this.getStageRemainingMs(record);
    if (stageRemainingMs != null) {
      return {
        kind: "stage",
        remainingMs: stageRemainingMs,
        totalMs: record.stageDurationMs,
        stageKey: record.stageKey
      };
    }
    const turnRemainingMs = this.getTurnRemainingMs(record);
    if (turnRemainingMs != null) {
      return {
        kind: "turn",
        remainingMs: turnRemainingMs,
        totalMs: record.turnRemainingMs,
        stageKey: record.stageKey
      };
    }
    return null;
  }


  getStageKey(state) {
    return resolveStageKey(state);
  }

  clearBotDispatch(record, playerID) {
    const key = String(playerID);
    if (record.botTimeoutIds?.[key]) {
      clearTimeout(record.botTimeoutIds[key]);
      delete record.botTimeoutIds[key];
    }
    if (record.botDispatchKeys?.[key]) {
      delete record.botDispatchKeys[key];
    }
  }

  clearAllBotDispatches(record) {
    if (!record?.botTimeoutIds) {
      record.botTimeoutIds = {};
    }
    if (!record?.botDispatchKeys) {
      record.botDispatchKeys = {};
    }

    for (const key of Object.keys(record.botTimeoutIds)) {
      clearTimeout(record.botTimeoutIds[key]);
    }
    record.botTimeoutIds = {};
    record.botDispatchKeys = {};
  }

  scheduleBotDispatch(matchID, record, stage, stateID, playerID) {
    const key = String(playerID);
    const dispatchKey = `${stateID}:${stage}:${key}`;
    if (record.botDispatchKeys?.[key] === dispatchKey) {
      return;
    }

    if (!record.botTimeoutIds) {
      record.botTimeoutIds = {};
    }
    if (!record.botDispatchKeys) {
      record.botDispatchKeys = {};
    }

    if (record.botTimeoutIds[key]) {
      clearTimeout(record.botTimeoutIds[key]);
    }
    record.botDispatchKeys[key] = dispatchKey;
    record.botTimeoutIds[key] = setTimeout(() => {
      this.dispatch({ matchID, move: "autoBot", playerID: key });
    }, this.botMoveDelayMs);
  }

  scheduleBotAction(matchID, state, record, stageKey) {
    if (!this.isBotPlayer || !state) return;

    const stage = stageKey ?? this.getStageKey(state);
    const stateID = state._stateID ?? 0;

    if (stage === "preGame:waiting") {
      const readyByPlayerId = state.G?.preGame?.readyByPlayerId ?? {};
      const players = state.G?.core?.players ?? state.ctx?.playOrder ?? [];
      const targetPlayerIds = players
        .map((playerID) => String(playerID))
        .filter(
          (playerID) =>
            this.isBotPlayer({ matchID, playerID, state }) &&
            !readyByPlayerId[playerID]
        );

      if (targetPlayerIds.length === 0) {
        this.clearAllBotDispatches(record);
        return;
      }

      const target = new Set(targetPlayerIds);
      for (const scheduledPlayerId of Object.keys(record.botDispatchKeys ?? {})) {
        if (!target.has(scheduledPlayerId)) {
          this.clearBotDispatch(record, scheduledPlayerId);
        }
      }
      for (const targetPlayerId of targetPlayerIds) {
        this.scheduleBotDispatch(
          matchID,
          record,
          stage,
          stateID,
          targetPlayerId
        );
      }
      return;
    }

    const playerID = getStagePlayers(state, stage)[0];
    const isBot = playerID != null && this.isBotPlayer({ matchID, playerID, state });
    const isBotStage = isBotActionStage(stage);
    if (!isBot || !isBotStage) {
      this.clearAllBotDispatches(record);
      return;
    }

    for (const scheduledId of Object.keys(record.botDispatchKeys ?? {})) {
      if (scheduledId !== String(playerID)) this.clearBotDispatch(record, scheduledId);
    }
    this.scheduleBotDispatch(matchID, record, stage, stateID, playerID);
  }
}
