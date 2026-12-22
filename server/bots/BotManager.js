import environment from "../../lib/config/environment.cjs";
const { readEnvironment } = environment;
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getBotFallbackMove, getStagePlayers, resolveStageKey } from "../stagePolicy.js";
import { SettleGraphV2Client } from "./SettleGraphV2Client.js";
import { SettleGraphV2BotManager } from "./settleGraphV2BotManager.js";
import { getBotModelSelection } from "../../lib/server/bots/modelSelection.js";

import { canPlayLlm, isLlmBotKey, isValidLlmSeat } from "../../lib/server/bots/llmConfig.js";
import { LlmBotManager } from "./llm/LlmBotManager.js";

const NATIVE_BOT_KEY = "settlegraph-v2";

export class BotManager {
  constructor({ botPlayerIds = [], settleGraphV2Manager = null, llmManager = null, env = process.env, logger = console } = {}) {
    this.botPlayerIds = new Set(botPlayerIds.map(String));
    this.settleGraphV2Manager = settleGraphV2Manager;
    this.llmManager = llmManager;
    this.env = env;
    this.logger = logger;
    this.matchBots = new Map();
  }

  isBotPlayer(playerID) {
    return this.botPlayerIds.has(String(playerID));
  }

  isBotPlayerForMatch(matchID, playerID) {
    return this.isBotPlayer(playerID) ||
      Boolean(this.matchBots.get(String(matchID))?.has(String(playerID)));
  }

  isLlmPlayerForMatch(matchID, playerID) {
    return isLlmBotKey(this.matchBots.get(String(matchID))?.get(String(playerID))?.botKey);
  }

  isSettleGraphPlayerForMatch(matchID, playerID) {
    return this.matchBots.get(String(matchID))?.get(String(playerID))?.botKey === NATIVE_BOT_KEY;
  }

  syncMatchBots(matchID, metadata) {
    this.setMatchSeats(matchID, Object.entries(metadata?.players ?? {}));
  }

  syncMatchBotsFromMatchData(matchID, matchData) {
    const seats = Array.isArray(matchData) ? matchData.filter((seat) => seat?.id != null) : [];
    this.setMatchSeats(matchID, seats.map((seat) => [String(seat.id), seat]));
  }

  setMatchSeats(matchID, seats) {
    const detected = new Map();
    for (const [playerID, seat] of seats) {
      const data = seat?.data;
      const botKey = data?.botKey ?? data?.bot;
      const accountId = data?.llmOwnerAccountId;
      if (botKey === NATIVE_BOT_KEY ||
          isValidLlmSeat({ matchID, playerID, botKey, accountId }, data?.llmSignature, this.env)) {
        detected.set(playerID, { botKey, accountId });
      }
    }
    this.matchBots.set(String(matchID), detected);
  }

  async chooseMoves(state, playerID, matchID = null) {
    const playerId = String(playerID);
    const isBot = matchID == null
      ? this.isBotPlayer(playerId)
      : this.isBotPlayerForMatch(matchID, playerId);
    if (!isBot) return [];

    const stageKey = resolveStageKey(state);
    if (stageKey === "preGame:waiting") return [{ move: "readyUp", args: [] }];
    const actors = getStagePlayers(state, stageKey);
    if (String(actors[0]) !== playerId) return [];
    const seats = this.matchBots.get(String(matchID));
    const controller = seats?.get(playerId);
    if (isLlmBotKey(controller?.botKey)) {
      if (this.llmManager && canPlayLlm(controller.accountId, controller.botKey, this.env)) {
        try {
          const hostedSeatCount = [...seats.values()].filter(({ botKey }) => isLlmBotKey(botKey)).length;
          return await this.llmManager.chooseMoves(state, playerId, matchID, controller.botKey, hostedSeatCount);
        } catch (error) {
          this.logger.warn?.("LLM decision unavailable; using timed stage move", {
            matchID, playerID: playerId, stateID: state._stateID, botKey: controller.botKey,
            reason: error?.code ?? "unavailable", move: getBotFallbackMove(state),
            ...(Number.isInteger(error?.status) ? { status: error.status } : {})
          });
        }
      } else {
        this.logger.warn?.("LLM seat disabled; using timed stage move", {
          matchID, playerID: playerId, stateID: state._stateID, botKey: controller.botKey
        });
      }
      return [{ move: getBotFallbackMove(state), args: [] }];
    }
    if (stageKey === "main:devCardChoice") return [{ move: "autoResolveDevCard", args: [] }];

    if (this.settleGraphV2Manager) {
      try {
        return await this.settleGraphV2Manager.chooseMoves(state, playerId, matchID);
      } catch (error) {
        this.logger.warn?.(
          "SettleGraph inference failed; using stage fallback",
          { matchID, playerID: playerId, error }
        );
      }
    }
    return [{ move: getBotFallbackMove(state), args: [] }];
  }

  confirmMoveApplied(matchID, playerID, stateID, move) {
    this.llmManager?.confirmMoveApplied?.(matchID, playerID, stateID, move);
  }

  deleteMatch(matchID) {
    this.matchBots.delete(String(matchID));
    this.llmManager?.deleteMatch(matchID);
  }

  close() {
    this.settleGraphV2Manager?.close();
    this.llmManager?.close();
  }
}

export function createBotManagerFromEnv({ logger = console, getTableChat } = {}) {
  const botPlayerIds = (readEnvironment(process.env, "SETTLEHEX_BOT_PLAYER_IDS") ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  let settleGraphV2Manager = null;
  if (readEnvironment(process.env, "SETTLEHEX_SETTLEGRAPH_V2_ENABLED") === "1") {
    const fileDir = path.dirname(fileURLToPath(import.meta.url));
    const workerPath = readEnvironment(process.env, "SETTLEHEX_SETTLEGRAPH_V2_WORKER") ??
      path.resolve(fileDir, "../../native/settlegraph/target/release/settlegraph-v2-worker");
    const client = new SettleGraphV2Client({
      workerPath,
      modelPath: getBotModelSelection().modelPath,
      expectedModel: getBotModelSelection(),
      workerCwd: readEnvironment(process.env, "SETTLEHEX_SETTLEGRAPH_V2_WORKER_CWD") ?? null,
      timeoutMs: readEnvironment(process.env, "SETTLEHEX_SETTLEGRAPH_V2_TIMEOUT_MS") ?? 3000,
      logger
    });
    settleGraphV2Manager = new SettleGraphV2BotManager({ client });
  }
  return new BotManager({ botPlayerIds, settleGraphV2Manager, llmManager: new LlmBotManager({ logger, getTableChat }), logger });
}
