import environment from "../../config/environment.cjs";
const { readEnvironment } = environment;
import { getMatchSetupData } from "./friendChallenge.js";
import { BOARD_SOURCE_IDS } from "../../shared/gameModes.js";
import { getBotModelSelection } from "../bots/modelSelection.js";
import { getLlmBotProfile, isLlmBotKey, listLlmOpponents } from "../bots/llmConfig.js";

export const BOT_MATCH_KIND = "bot_game";

export const BOT_KEYS = Object.freeze({
  SETTLEGRAPH_V2: "settlegraph-v2",
});

const BOT_DESCRIPTORS = Object.freeze({
  [BOT_KEYS.SETTLEGRAPH_V2]: Object.freeze({
    key: BOT_KEYS.SETTLEGRAPH_V2,
    get displayName() { return getBotModelSelection().displayName; },
    boardSourceId: BOARD_SOURCE_IDS.DUEL_FAIR_FREEFORM_V1,
  }),
});

export const resolveBotDescriptor = (botKey = BOT_KEYS.SETTLEGRAPH_V2) => {
  const llmProfile = isLlmBotKey(botKey) ? getLlmBotProfile(botKey) : null;
  if (llmProfile) {
    return { ...llmProfile, boardSourceId: BOARD_SOURCE_IDS.DUEL_FAIR_OFFICIAL_V1 };
  }
  if (typeof botKey !== "string" || !Object.hasOwn(BOT_DESCRIPTORS, botKey)) {
    throw Object.assign(new Error(typeof botKey === "string" ? `Unknown bot: ${botKey}` : "Unknown bot"), { status: 400 });
  }
  return BOT_DESCRIPTORS[botKey];
};

export const isBotEnabled = (botKey, env = process.env) => {
  if (isLlmBotKey(botKey)) return false;
  resolveBotDescriptor(botKey);
  return readEnvironment(env, "SETTLEHEX_SETTLEGRAPH_V2_ENABLED") === "1";
};

export const listBotOpponents = (accountId, env = process.env) => {
  const nativeOpponents = [];
  const nativeVisible = readEnvironment(env, "NEXT_PUBLIC_SETTLEHEX_SETTLEGRAPH_V2")
    ?? process.env.NEXT_PUBLIC_SETTLEHEX_SETTLEGRAPH_V2;
  if (nativeVisible === "1" && isBotEnabled(BOT_KEYS.SETTLEGRAPH_V2, env)) {
    try {
      const { key, displayName } = resolveBotDescriptor(BOT_KEYS.SETTLEGRAPH_V2);
      nativeOpponents.push({ key, displayName });
    } catch {
      // Human play stays available when the native model manifest is unavailable.
    }
  }
  return [...nativeOpponents, ...listLlmOpponents(accountId, env)];
};

export const buildBotMatchSetupData = (setupData = {}, botKey = BOT_KEYS.SETTLEGRAPH_V2) => {
  const descriptor = resolveBotDescriptor(botKey);
  return {
    ...setupData,
    ...(descriptor.boardSourceId
      ? {
          modeId: "duel",
          rulesetId: "duel",
          boardSourceId: descriptor.boardSourceId,
          botKey: descriptor.key,
        }
      : {}),
    matchKind: BOT_MATCH_KIND,
  };
};

export const isBotMatch = (match = {}) =>
  getMatchSetupData(match)?.matchKind === BOT_MATCH_KIND;
