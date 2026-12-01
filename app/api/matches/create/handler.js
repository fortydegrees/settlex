import { readMatchRequestBody, invalidMatchRequest } from "../../../../lib/server/matches/matchRequest.js";
import { NextResponse } from "next/server";
import { getSessionAccount } from "../../../../lib/server/accounts/getSessionAccount.js";
import {
  createBotMatchForAccount,
  createMatchForAccount,
} from "../../../../lib/server/matches/createMatchForAccount.js";
import { resolveMatchCreationMode } from "../../../../lib/server/matches/gameModeSetupData.js";
import { readOptionalMatchmakingMutationToken } from "../../../../lib/server/matches/matchmakingMutation.js";
import { isLlmBotKey } from "../../../../lib/server/bots/llmConfig.js";
import { BOT_KEYS, isBotEnabled } from "../../../../lib/server/matches/botMatch.js";
import { writeMatchCredentialCookie } from "../../../../lib/server/session/matchCredentialCookie.js";

const unauthorizedResponse = () =>
  NextResponse.json({ error: "You must create or restore an account first." }, { status: 401 });

const errorResponse = (error) =>
  NextResponse.json(
    { error: error?.message ?? "Failed to create match" },
    { status: error?.status ?? 500 }
  );

export const createMatchCreateRoute =
  ({
    getSessionAccount: getSessionAccountImpl = getSessionAccount,
    createBotMatchForAccount:
      createBotMatchForAccountImpl = createBotMatchForAccount,
    createMatchForAccount: createMatchForAccountImpl = createMatchForAccount,
    isBotEnabled: isBotEnabledImpl = isBotEnabled,
  } = {}) =>
  async (request) => {
    try {
      const sessionAccount = await getSessionAccountImpl({
        cookieHeader: request.headers.get("cookie") ?? "",
      });

      if (!sessionAccount?.account) {
        return unauthorizedResponse();
      }

      const payload = await readMatchRequestBody(request);
      if (["matchKind", "friendChallenge", "isPrivate"].some(field => Object.hasOwn(payload, field))) {
        throw invalidMatchRequest("Match invitation and visibility metadata are managed by the server.");
      }
      if (payload?.matchmaking === true) {
        throw Object.assign(
          new Error("Public matchmaking must use /api/matches/matchmake."),
          { status: 400 }
        );
      }
      if (payload.opponentType != null && !["human", "bot"].includes(payload.opponentType)) {
        throw invalidMatchRequest("Invalid opponent type.");
      }
      const isBotMatch = payload.opponentType === "bot";
      const botKey = payload?.botKey ?? BOT_KEYS.SETTLEGRAPH_V2;
      const isLlmMatch = isBotMatch && isLlmBotKey(botKey);
      if (!isLlmMatch && isLlmBotKey(payload?.setupData?.botKey)) {
        throw Object.assign(new Error("LLM bot setup is server-owned."), { status: 403 });
      }
      if (isBotMatch && !isLlmMatch && !isBotEnabledImpl(botKey)) {
        throw Object.assign(
          new Error("SettleGraph bot is not enabled on this server."),
          { status: 503 }
        );
      }

      const creationMode = resolveMatchCreationMode(isLlmMatch ? { modeId: "duel" } : {
        modeId: payload?.modeId,
        numPlayers: payload.numPlayers,
        setupData: payload?.setupData,
      });
      if (isBotMatch && creationMode.numPlayers !== 2) {
        throw invalidMatchRequest("Bot games require duel mode.");
      }
      const createMatch = isBotMatch ? createBotMatchForAccountImpl : createMatchForAccountImpl;
      const mutationIdentity = isBotMatch
        ? {}
        : {
            matchmakingRequestId: readOptionalMatchmakingMutationToken(
              payload?.matchmakingRequestId,
              "matchmakingRequestId"
            ),
            requestedCredentials: readOptionalMatchmakingMutationToken(
              payload?.requestedCredentials,
              "requestedCredentials"
            ),
          };
      const result = await createMatch({
        account: sessionAccount.account,
        numPlayers: creationMode.numPlayers,
        setupData: creationMode.setupData,
        ...(isBotMatch ? { botKey } : {}),
        ...mutationIdentity,
      });

      const response = NextResponse.json(result);
      writeMatchCredentialCookie(response, {
        matchID: result?.matchID,
        playerID: result?.playerID,
        credentials: result?.playerCredentials,
      });
      return response;
    } catch (error) {
      return errorResponse(error);
    }
  };

export const POST = createMatchCreateRoute();
