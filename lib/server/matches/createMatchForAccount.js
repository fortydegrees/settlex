import {
  GAME_NAME,
  assertOk,
  getGameServerBaseUrl,
  getLobbyMatchUrl,
  joinMatchForAccount,
} from "./joinMatchForAccount.js";
import { getPool } from "../db/getPool.js";
import { leaveMatchForAccount } from "./leaveMatchForAccount.js";
import { canPlayLlm, isLlmBotKey, signLlmSeat } from "../bots/llmConfig.js";
import {
  BOT_KEYS,
  buildBotMatchSetupData,
  resolveBotDescriptor,
} from "./botMatch.js";

export const createMatchForAccount = async ({
  fetchImpl = fetch,
  baseUrl,
  account,
  numPlayers = 2,
  creatorSeatId = "0",
  unlisted = false,
  setupData,
  matchmakingRequestId,
  requestedCredentials,
  publicMatchmaking = false,
  pool,
} = {}) => {
  const resolvedBaseUrl = getGameServerBaseUrl(baseUrl);
  const resolvedSetupData = publicMatchmaking ? { ...setupData, matchKind: "public" } : setupData;

  const created = await fetchImpl(`${resolvedBaseUrl}/games/${GAME_NAME}/create`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      numPlayers,
      ...(unlisted ? { unlisted } : {}),
      ...(resolvedSetupData ? { setupData: resolvedSetupData } : {}),
    }),
  }).then(assertOk);

  if (!created?.matchID) {
    throw new Error("Create succeeded but returned no matchID.");
  }

  if (publicMatchmaking) {
    await (pool ?? getPool()).query(
      "INSERT INTO public_matchmaking_matches (match_id) VALUES ($1)",
      [created.matchID],
    );
  }

  const joined = await joinMatchForAccount({
    fetchImpl,
    baseUrl: resolvedBaseUrl,
    account,
    matchID: created.matchID,
    playerID: String(creatorSeatId),
    matchmakingRequestId,
    requestedCredentials,
  });

  const match = await fetchImpl(getLobbyMatchUrl(created.matchID, resolvedBaseUrl), {
    method: "GET",
  }).then(assertOk);

  return {
    matchID: created.matchID,
    playerID: String(creatorSeatId),
    playerCredentials: joined?.playerCredentials,
    match,
  };
};

export const createBotMatchForAccount = async ({
  fetchImpl,
  baseUrl,
  account,
  numPlayers = 2,
  setupData,
  botKey = BOT_KEYS.SETTLEGRAPH_V2,
  createMatchForAccountImpl = createMatchForAccount,
  joinMatchForAccountImpl = joinMatchForAccount,
  leaveMatchForAccountImpl = leaveMatchForAccount,
  logger = console,
} = {}) => {
  const llm = isLlmBotKey(botKey);
  if (llm && !canPlayLlm(account?.id, botKey)) {
    throw Object.assign(new Error("This bot opponent is unavailable for your account."), { status: 403 });
  }
  const bot = resolveBotDescriptor(botKey);
  const transport = {
    ...(fetchImpl ? { fetchImpl } : {}),
    ...(baseUrl ? { baseUrl } : {}),
  };
  const created = await createMatchForAccountImpl({
    ...transport,
    account,
    numPlayers: llm ? 2 : numPlayers,
    ...(llm ? { unlisted: true } : {}),
    setupData: buildBotMatchSetupData(llm ? undefined : setupData, bot.key),
  });

  try {
    const playerID = "1";
    await joinMatchForAccountImpl({
      ...transport,
      account,
      matchID: created.matchID,
      playerID,
      participant: {
        participantType: "bot",
        botKey: bot.key,
        usernameSnapshot: bot.displayName,
        avatarSnapshot: { emoji: "🤖", color: "royal" },
        ...(llm ? {
          llmOwnerAccountId: account.id,
          llmSignature: signLlmSeat({
            matchID: created.matchID, playerID, botKey: bot.key, accountId: account.id,
          }),
        } : {}),
      },
    });
    return created;
  } catch (error) {
    try {
      await leaveMatchForAccountImpl({
        ...transport,
        account,
        matchID: created.matchID,
        playerID: created.playerID,
        credentials: created.playerCredentials,
      });
    } catch (cleanupError) {
      logger.error("Failed to clean up private bot match after setup failure", {
        matchID: created.matchID,
        accountId: account?.id,
        error: cleanupError,
      });
    }
    throw error;
  }
};
