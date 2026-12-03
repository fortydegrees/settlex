import { NextResponse } from "next/server";
import { getSessionAccount } from "../../../../lib/server/accounts/getSessionAccount.js";
import { withMatchMutationLock } from "../../../../lib/server/matches/matchMutationLock.js";
import {
  readMatchRequestBody,
  requireMatchID,
  requirePlayerID,
} from "../../../../lib/server/matches/matchRequest.js";
import { lobbyErrorResponse, lobbyUnauthorizedResponse } from "../handler.js";

// Shared shape of the seated lobby actions (leave, start, presence): a signed-in
// account, the seat's playerID and credentials in the body, and one lobby
// mutation at a time per match.
export const createLobbySeatRoute =
  ({
    action,
    fallbackError,
    getSessionAccount: getSessionAccountImpl = getSessionAccount,
    withMatchMutationLock: withLock = withMatchMutationLock,
    now = () => new Date(),
    onResult,
  }) =>
  async (request, { params } = {}) => {
    try {
      const session = await getSessionAccountImpl({ cookieHeader: request.headers.get("cookie") ?? "" });
      if (!session?.account) return lobbyUnauthorizedResponse();
      const matchID = requireMatchID((await params)?.matchID);
      const payload = await readMatchRequestBody(request);
      const playerID = requirePlayerID(payload.playerID);
      if (typeof payload.credentials !== "string" || !payload.credentials) {
        return NextResponse.json({ error: "credentials are required" }, { status: 400 });
      }
      const result = await withLock({
        matchID,
        run: () => action({
          account: session.account,
          matchID,
          playerID,
          credentials: payload.credentials,
          now: now(),
        }),
      });
      const response = NextResponse.json(result);
      onResult?.(response, { matchID, playerID, result });
      return response;
    } catch (error) {
      return lobbyErrorResponse(error, fallbackError);
    }
  };
