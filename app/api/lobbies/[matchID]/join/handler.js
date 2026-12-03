import { NextResponse } from "next/server";
import { getSessionAccount } from "../../../../../lib/server/accounts/getSessionAccount.js";
import {
  finalizeAlertsAfterHumanJoin,
  reserveAlertsBeforeHumanJoin,
  restoreAlertsAfterFailedHumanJoin,
} from "../../../../../lib/server/matchAlerts/humanMatchAlertPause.js";
import { joinLobbyForAccount } from "../../../../../lib/server/matches/lobbies.js";
import { withMatchMutationLock } from "../../../../../lib/server/matches/matchMutationLock.js";
import { requireMatchID } from "../../../../../lib/server/matches/matchRequest.js";
import { writeMatchCredentialCookie } from "../../../../../lib/server/session/matchCredentialCookie.js";
import { lobbyErrorResponse, lobbyUnauthorizedResponse } from "../../handler.js";

// Anyone holding the lobby link may join an open seat: for a private lobby the
// unlisted match ID is the invitation.
export const createLobbyJoinRoute =
  ({
    getSessionAccount: getSessionAccountImpl = getSessionAccount,
    joinLobbyForAccount: joinLobby = joinLobbyForAccount,
    withMatchMutationLock: withLock = withMatchMutationLock,
    reserveAlertsBeforeHumanJoin: reserveAlerts = reserveAlertsBeforeHumanJoin,
    finalizeAlertsAfterHumanJoin: finalizeAlerts = finalizeAlertsAfterHumanJoin,
    restoreAlertsAfterFailedHumanJoin: restoreAlerts = restoreAlertsAfterFailedHumanJoin,
    logger = console,
    now = () => new Date(),
  } = {}) =>
  async (request, { params } = {}) => {
    try {
      const session = await getSessionAccountImpl({ cookieHeader: request.headers.get("cookie") ?? "" });
      if (!session?.account) return lobbyUnauthorizedResponse();
      const account = session.account;
      const matchID = requireMatchID((await params)?.matchID);

      const result = await withLock({
        matchID,
        run: () => joinLobby({
          account,
          matchID,
          now: now(),
          beforeJoin: ({ liveMatch, playerID }) => reserveAlerts({
            liveMatch, joiningAccountId: account.id, joiningPlayerId: playerID, participantType: "human", matchID,
          }),
          afterJoin: async ({ reservation }) => {
            if (!reservation) return;
            try {
              await finalizeAlerts({ reservation });
            } catch (error) {
              logger.warn("Failed to finalize match alert pause after lobby join", { matchID, error });
            }
          },
          onJoinFailed: async ({ reservation, playerID, error }) => {
            if (!reservation) return;
            try {
              await restoreAlerts({
                reservation, joiningAccountId: account.id, joiningPlayerId: playerID, matchID, joinError: error,
              });
            } catch (restoreError) {
              logger.error("Failed to restore match alerts after rejected lobby join", { matchID, error: restoreError });
            }
          },
        }),
      });

      const response = NextResponse.json(result);
      writeMatchCredentialCookie(response, {
        matchID,
        playerID: result?.playerID,
        credentials: result?.playerCredentials,
      });
      return response;
    } catch (error) {
      return lobbyErrorResponse(error, "Failed to join the lobby");
    }
  };

export const POST = createLobbyJoinRoute();
