import { requireMatchID, readMatchRequestBody } from "../../../../../lib/server/matches/matchRequest.js";
import { NextResponse } from "next/server";
import { getSessionAccount } from "../../../../../lib/server/accounts/getSessionAccount.js";
import {
  getFriendChallengeData,
  isFriendChallengeMatch,
  resolveFriendChallengeState,
} from "../../../../../lib/server/matches/friendChallenge.js";
import { getLiveMatch } from "../../../../../lib/server/matches/getLiveMatch.js";
import { withMatchMutationLock } from "../../../../../lib/server/matches/matchMutationLock.js";
import { leaveMatchForAccount } from "../../../../../lib/server/matches/leaveMatchForAccount.js";
import { isLiveSeatOccupied } from "../../../../../lib/shared/playerIdentity.js";

const unauthorizedResponse = () =>
  NextResponse.json({ error: "You must create or restore an account first." }, { status: 401 });

const errorResponse = (error) =>
  NextResponse.json(
    { error: error?.message ?? "Failed to cancel challenge" },
    { status: error?.status ?? 500 }
  );

const findPlayerBySeatId = (match, seatId) => {
  const players = Array.isArray(match?.players)
    ? match.players
    : Object.values(match?.players ?? {});
  return players.find((player) => String(player?.id) === String(seatId)) ?? null;
};

export const createChallengeCancelRoute =
  ({
    getSessionAccount: getSessionAccountImpl = getSessionAccount,
    getLiveMatch: getLiveMatchImpl = getLiveMatch,
    withMatchMutationLock: withMatchMutationLockImpl = withMatchMutationLock,
    leaveMatchForAccount: leaveMatchForAccountImpl = leaveMatchForAccount,
    now = () => new Date(),
  } = {}) =>
  async (request, { params } = {}) => {
    try {
      const sessionAccount = await getSessionAccountImpl({
        cookieHeader: request.headers.get("cookie") ?? "",
      });

      if (!sessionAccount?.account) {
        return unauthorizedResponse();
      }

      const matchID = requireMatchID((await params)?.matchID);
      const payload = request.body === null ? {} : await readMatchRequestBody(request);
      return await withMatchMutationLockImpl({
        matchID,
        run: async () => {
          const liveMatch = await getLiveMatchImpl({ matchID });

          if (!isFriendChallengeMatch(liveMatch)) {
            return NextResponse.json({ matchID, canceled: true, status: "expired" });
          }

          const friendChallenge = getFriendChallengeData(liveMatch);
          const challengeState = resolveFriendChallengeState(liveMatch, { now: now() });
          const inviterAccountId = friendChallenge?.inviterAccountId ?? null;
          const inviterSeatId = String(friendChallenge?.inviterSeatId ?? "");

          if (inviterAccountId !== sessionAccount.account.id) {
            return NextResponse.json(
              { error: "Only the inviter can cancel this challenge." },
              { status: 403 }
            );
          }

          if (challengeState.status === "accepted") {
            return NextResponse.json({ matchID, canceled: false, status: "accepted" });
          }

          if (!payload?.credentials) {
            return NextResponse.json({ error: "credentials are required" }, { status: 400 });
          }

          const inviterPlayer = findPlayerBySeatId(liveMatch, inviterSeatId);
          if (!isLiveSeatOccupied(inviterPlayer)) {
            return NextResponse.json({ matchID, canceled: true, status: "expired" });
          }

          await leaveMatchForAccountImpl({
            account: sessionAccount.account,
            matchID,
            playerID: inviterSeatId,
            credentials: payload.credentials,
          });

          return NextResponse.json({
            matchID,
            playerID: inviterSeatId,
            canceled: true,
          });
        },
      });
    } catch (error) {
      return errorResponse(error);
    }
  };

export const POST = createChallengeCancelRoute();
