import { readMatchRequestBody, requireMatchID, requirePlayerID } from "../../../../lib/server/matches/matchRequest.js";
import { NextResponse } from "next/server";
import { getSessionAccount } from "../../../../lib/server/accounts/getSessionAccount.js";
import { getLiveMatch } from "../../../../lib/server/matches/getLiveMatch.js";
import { leaveMatchForAccount } from "../../../../lib/server/matches/leaveMatchForAccount.js";
import { withMatchMutationLock } from "../../../../lib/server/matches/matchMutationLock.js";
import { assertOk, getGameServerBaseUrl } from "../../../../lib/server/matches/joinMatchForAccount.js";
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

const readInterruptedDuelStatus = async ({ matchID, playerID, credentials, accountId }) => {
  const response = await fetch(`${getGameServerBaseUrl()}/internal/interrupted-duel/${encodeURIComponent(matchID)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ playerID, credentials, accountId }),
    signal: AbortSignal.timeout(10_000),
  });
  const result = await assertOk(response);
  return result?.status;
};

export const createMatchLeaveRoute =
  ({
    getSessionAccount: getSessionAccountImpl = getSessionAccount,
    readInterruptedDuelStatus: readInterruptedDuelStatusImpl = readInterruptedDuelStatus,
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
          if (request.method === "PUT") {
            if (typeof payload.checkOnly !== "boolean") {
              throw Object.assign(new Error("A duel recovery operation is required."), { status: 400 });
            }
            const accountId = sessionAccount.account.id;
            if (!accountId || payload.accountId !== accountId) {
              throw Object.assign(new Error("Sign in with the account that joined this duel."), { status: 403 });
            }
            const status = await readInterruptedDuelStatusImpl({
              matchID, playerID, credentials: payload.credentials, accountId,
            });
            if (!["released", "filled", "waiting"].includes(status)) {
              throw Object.assign(new Error("Couldn’t verify the duel."), { status: 503 });
            }
            if (status !== "waiting" || payload.checkOnly === true) return { matchID, playerID, status };
            const receipt = await leaveMatchForAccountImpl({
              account: sessionAccount.account, matchID, playerID, credentials: payload.credentials,
            });
            if (receipt?.left !== true || receipt.matchID !== matchID || receipt.playerID !== playerID) {
              throw Object.assign(new Error("Couldn’t confirm you left the duel."), { status: 503 });
            }
            return { matchID, playerID, status: "released" };
          }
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
      if (request.method === "POST" || result.status === "released") {
        clearMatchCredentialCookie(response, { matchID, playerID });
      }
      return response;
    } catch (error) {
      return errorResponse(error);
    }
  };

export const POST = createMatchLeaveRoute();
// A server from before interrupted-duel reconciliation rejects PUT. A new
// client's read-only check can never fall through to its ordinary POST leave.
export const PUT = POST;
