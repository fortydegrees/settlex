import { rankedAccountRequired } from "../../../../lib/server/matches/rankedAccountRequired.js";
import { readMatchRequestBody, requireMatchID, requirePlayerID } from "../../../../lib/server/matches/matchRequest.js";
import { NextResponse } from "next/server";
import { getSessionAccount } from "../../../../lib/server/accounts/getSessionAccount.js";
import {
  finalizeAlertsAfterHumanJoin,
  reserveAlertsBeforeHumanJoin,
  restoreAlertsAfterFailedHumanJoin,
} from "../../../../lib/server/matchAlerts/humanMatchAlertPause.js";
import { getMatchSetupData, isFriendChallengeMatch } from "../../../../lib/server/matches/matchSetupData.js";
import { isBotMatch } from "../../../../lib/server/matches/botMatch.js";
import { findHumanSeatForAccount } from "../../../../lib/server/matches/humanSeatOwnership.js";
import { getLiveMatch } from "../../../../lib/server/matches/getLiveMatch.js";
import { joinMatchForAccount } from "../../../../lib/server/matches/joinMatchForAccount.js";
import { withMatchMutationLock } from "../../../../lib/server/matches/matchMutationLock.js";
import { readOptionalMatchmakingMutationToken } from "../../../../lib/server/matches/matchmakingMutation.js";
import { writeMatchCredentialCookie } from "../../../../lib/server/session/matchCredentialCookie.js";

const unauthorizedResponse = () =>
  NextResponse.json({ error: "You must create or restore an account first." }, { status: 401 });

const errorResponse = (error) =>
  NextResponse.json(
    { error: error?.message ?? "Failed to join match" },
    { status: error?.status ?? 500 }
  );

export const createMatchJoinRoute =
  ({
    getSessionAccount: getSessionAccountImpl = getSessionAccount,
    getLiveMatch: getLiveMatchImpl = getLiveMatch,
    joinMatchForAccount: joinMatchForAccountImpl = joinMatchForAccount,
    reserveAlertsBeforeHumanJoin:
      reserveAlertsBeforeHumanJoinImpl = reserveAlertsBeforeHumanJoin,
    finalizeAlertsAfterHumanJoin:
      finalizeAlertsAfterHumanJoinImpl = finalizeAlertsAfterHumanJoin,
    restoreAlertsAfterFailedHumanJoin:
      restoreAlertsAfterFailedHumanJoinImpl = restoreAlertsAfterFailedHumanJoin,
    withMatchMutationLock: withMatchMutationLockImpl = withMatchMutationLock,
    logger = console,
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
      if (payload?.participantType === "bot") {
        return NextResponse.json(
          { error: "Bot seats are created with bot matches." },
          { status: 403 }
        );
      }
      const matchID = requireMatchID(payload.matchID);
      const playerID = requirePlayerID(payload.playerID);
      const participantType = "human";
      const matchMutation = {
        matchID,
        run: async () => {
          const liveMatch = await getLiveMatchImpl({
            matchID,
          });

          if (isBotMatch(liveMatch)) {
            return {
              response: NextResponse.json(
                { error: "Bot matches finish setup on the server." },
                { status: 403 }
              ),
            };
          }

          if (isFriendChallengeMatch(liveMatch)) {
            return {
              response: NextResponse.json(
                { error: "This invite has ended. Ask your friend for a new link." },
                { status: 403 }
              ),
            };
          }

          // A lobby seats its players itself. A seat someone gave up stays
          // empty rather than going to whoever has the match id.
          if (getMatchSetupData(liveMatch)?.matchKind === "lobby") {
            return {
              response: NextResponse.json(
                { error: "Seats in a lobby game are only given out by its lobby." },
                { status: 403 }
              ),
            };
          }

          if (
            participantType === "human" &&
            findHumanSeatForAccount({
              match: liveMatch,
              accountId: sessionAccount.account.id,
            })
          ) {
            return {
              response: NextResponse.json(
                {
                  error: "You are already seated in this match.",
                  code: "ACCOUNT_ALREADY_SEATED",
                },
                { status: 409 }
              ),
            };
          }

          if (getMatchSetupData(liveMatch)?.matchKind === "public" && sessionAccount.account.status !== "claimed") {
            return { response: rankedAccountRequired(sessionAccount.account) };
          }

          const reservation = await reserveAlertsBeforeHumanJoinImpl({
            liveMatch,
            joiningAccountId: sessionAccount.account.id,
            joiningPlayerId: playerID,
            participantType,
            matchID,
          });

          let result;
          try {
            const mutationIdentity = {
              matchmakingRequestId: readOptionalMatchmakingMutationToken(
                payload?.matchmakingRequestId, "matchmakingRequestId"
              ),
              requestedCredentials: readOptionalMatchmakingMutationToken(
                payload?.requestedCredentials, "requestedCredentials"
              ),
            };
            result = await joinMatchForAccountImpl({
              account: sessionAccount.account,
              matchID,
              playerID,
              ...mutationIdentity,
            });
          } catch (error) {
            if (reservation) {
              try {
                await restoreAlertsAfterFailedHumanJoinImpl({
                  reservation,
                  joiningAccountId: sessionAccount.account.id,
                  joiningPlayerId: playerID,
                  matchID,
                  joinError: error,
                });
              } catch (restoreError) {
                logger.error("Failed to restore match alerts after rejected human join", {
                  matchID,
                  accountId: sessionAccount.account.id,
                  error: restoreError,
                });
              }
            }
            throw error;
          }

          if (reservation) {
            try {
              await finalizeAlertsAfterHumanJoinImpl({ reservation });
            } catch (finalizeError) {
              logger.warn("Failed to finalize match alert pause after human join", {
                matchID,
                accountId: sessionAccount.account.id,
                error: finalizeError,
              });
            }
          }

          return { result };
        },
      };
      const outcome = await withMatchMutationLockImpl({
        matchID: "public-matchmaking:duel",
        run: () => withMatchMutationLockImpl(matchMutation),
      });

      if (outcome?.response) return outcome.response;
      const result = outcome?.result;

      const response = NextResponse.json(result);
      writeMatchCredentialCookie(response, {
        matchID,
        playerID: result?.playerID ?? playerID,
        credentials: result?.playerCredentials,
      });
      return response;
    } catch (error) {
      return errorResponse(error);
    }
  };

export const POST = createMatchJoinRoute();
