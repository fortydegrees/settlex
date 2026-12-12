import { rankedAccountRequired } from "../../../../lib/server/matches/rankedAccountRequired.js";
import { NextResponse } from "next/server";
import { BOARD_SOURCE_IDS } from "../../../../lib/shared/gameModes.js";

import { getSessionAccount } from "../../../../lib/server/accounts/getSessionAccount.js";
import { cancelPublicMatchmakingForAccount } from "../../../../lib/server/matches/cancelPublicMatchmakingForAccount.js";
import { resolveMatchCreationMode } from "../../../../lib/server/matches/gameModeSetupData.js";
import { matchmakePublicMatchForAccount } from "../../../../lib/server/matches/matchmakePublicMatchForAccount.js";
import { readOptionalMatchmakingMutationToken } from "../../../../lib/server/matches/matchmakingMutation.js";
import {
  clearMatchCredentialCookie,
  writeMatchCredentialCookie,
} from "../../../../lib/server/session/matchCredentialCookie.js";

const unauthorizedResponse = () =>
  NextResponse.json(
    { error: "You must create or restore an account first." },
    { status: 401 }
  );

const errorResponse = (error) =>
  NextResponse.json(
    { error: error?.message ?? "Failed to find a public match." },
    { status: error?.status ?? 500 }
  );

const readRequiredToken = (value, fieldName) => {
  const token = readOptionalMatchmakingMutationToken(value, fieldName);
  if (token) return token;
  throw Object.assign(new Error(`${fieldName} is required`), { status: 400 });
};

const resolvePublicMatchmakingMode = (modeId = "duel") => {
  if (modeId !== "duel") {
    throw Object.assign(new Error("Public matchmaking supports duel mode only."), {
      status: 400,
    });
  }
  return resolveMatchCreationMode({
    modeId,
    numPlayers: 2,
    setupData: { boardSourceId: BOARD_SOURCE_IDS.DUEL_FAIR_FREEFORM_V1 },
  });
};

export const createPublicMatchmakingRoute =
  ({
    getSessionAccount: getSessionAccountImpl = getSessionAccount,
    matchmakePublicMatchForAccount:
      matchmakePublicMatchForAccountImpl = matchmakePublicMatchForAccount,
  } = {}) =>
  async (request) => {
    try {
      const sessionAccount = await getSessionAccountImpl({
        cookieHeader: request.headers.get("cookie") ?? "",
      });
      if (sessionAccount?.account?.status !== "claimed") return rankedAccountRequired(sessionAccount?.account);

      const payload = await request.json();
      const creationMode = resolvePublicMatchmakingMode(payload?.modeId ?? "duel");
      const result = await matchmakePublicMatchForAccountImpl({
        account: sessionAccount.account,
        modeId: creationMode.setupData?.modeId ?? payload?.modeId,
        numPlayers: creationMode.numPlayers,
        setupData: creationMode.setupData,
        matchmakingRequestId: readRequiredToken(
          payload?.requestId,
          "requestId"
        ),
        requestedCredentials: readRequiredToken(
          payload?.requestedCredentials,
          "requestedCredentials"
        ),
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

export const POST = createPublicMatchmakingRoute();

export const createPublicMatchmakingCancelRoute =
  ({
    getSessionAccount: getSessionAccountImpl = getSessionAccount,
    cancelPublicMatchmakingForAccount:
      cancelPublicMatchmakingForAccountImpl = cancelPublicMatchmakingForAccount,
  } = {}) =>
  async (request) => {
    try {
      const sessionAccount = await getSessionAccountImpl({
        cookieHeader: request.headers.get("cookie") ?? "",
      });
      if (!sessionAccount?.account) return unauthorizedResponse();

      const expectedAccount = request.headers.get("X-SettleHex-Account");
      if (expectedAccount && expectedAccount !== sessionAccount.account.id) {
        return NextResponse.json({ code: "ACCOUNT_CHANGED", error: "Switch back to the account that started this search." }, { status: 409 });
      }

      const payload = await request.json();
      const creationMode = resolvePublicMatchmakingMode(payload?.modeId ?? "duel");
      const result = await cancelPublicMatchmakingForAccountImpl({
        account: sessionAccount.account,
        modeId: creationMode.setupData?.modeId ?? "duel",
        matchmakingRequestId: readRequiredToken(payload?.requestId, "requestId"),
        requestedCredentials: readRequiredToken(
          payload?.requestedCredentials,
          "requestedCredentials"
        ),
      });
      const response = NextResponse.json(result);
      for (const seat of result?.seats ?? []) {
        clearMatchCredentialCookie(response, seat);
      }
      if (result?.status === "match_found") {
        writeMatchCredentialCookie(response, {
          matchID: result.matchID,
          playerID: result.playerID,
          credentials: result.playerCredentials,
        });
      }
      return response;
    } catch (error) {
      return errorResponse(error);
    }
  };

export const DELETE = createPublicMatchmakingCancelRoute();
