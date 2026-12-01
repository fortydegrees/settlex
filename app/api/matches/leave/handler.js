import { readMatchRequestBody, requireMatchID, requirePlayerID } from "../../../../lib/server/matches/matchRequest.js";
import { NextResponse } from "next/server";
import { getSessionAccount } from "../../../../lib/server/accounts/getSessionAccount.js";
import { getLiveMatch } from "../../../../lib/server/matches/getLiveMatch.js";
import { leaveMatchForAccount } from "../../../../lib/server/matches/leaveMatchForAccount.js";
import { withMatchMutationLock } from "../../../../lib/server/matches/matchMutationLock.js";
import { clearMatchCredentialCookie } from "../../../../lib/server/session/matchCredentialCookie.js";
import { isLiveSeatOccupied } from "../../../../lib/shared/playerIdentity.js";

const unauthorizedResponse = () =>
  NextResponse.json({ error: "You must create or restore an account first." }, { status: 401 });

const errorResponse = (error) =>
  NextResponse.json(
    {
      error: error?.message ?? "Failed to leave match",
      ...(error?.code ? { code: error.code } : {}),
    },
    { status: error?.status ?? 500 }
  );

const getPlayers = (match = {}) => {
  const players = match?.players;
  return Array.isArray(players) ? players.filter(Boolean) : Object.values(players ?? {});
};

const isOccupiedHumanSeat = (player = {}) =>
  isLiveSeatOccupied(player) &&
  player?.data?.participantType !== "bot";

const isFilledHumanDuelForAccount = ({ match, accountId, playerID }) => {
  const players = getPlayers(match);
  if (players.length !== 2 || !players.every(isOccupiedHumanSeat)) return false;
  const requestedSeat = players.find(
    (player) => String(player?.id) === String(playerID)
  );
  return requestedSeat?.data?.accountId === accountId;
};

export const createMatchLeaveRoute =
  ({
    getSessionAccount: getSessionAccountImpl = getSessionAccount,
    getLiveMatch: getLiveMatchImpl = getLiveMatch,
    leaveMatchForAccount: leaveMatchForAccountImpl = leaveMatchForAccount,
    withMatchMutationLock: withMatchMutationLockImpl = withMatchMutationLock,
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
      const matchID = requireMatchID(payload.matchID);
      const playerID = requirePlayerID(payload.playerID);
      const result = await withMatchMutationLockImpl({
        matchID,
        run: async () => {
          if (payload?.intent === "matchmaking_cancel") {
            const liveMatch = await getLiveMatchImpl({
              matchID,
            });
            if (
              isFilledHumanDuelForAccount({
                match: liveMatch,
                accountId: sessionAccount.account.id,
                playerID,
              })
            ) {
              throw Object.assign(
                new Error("Another player has joined your duel."),
                { status: 409, code: "MATCH_FOUND" }
              );
            }
          }

          return leaveMatchForAccountImpl({
            account: sessionAccount.account,
            matchID,
            playerID,
            credentials: payload?.credentials,
          });
        },
      });

      const response = NextResponse.json(result);
      clearMatchCredentialCookie(response, {
        matchID,
        playerID,
      });
      return response;
    } catch (error) {
      return errorResponse(error);
    }
  };

export const POST = createMatchLeaveRoute();
