import { NextResponse } from "next/server";
import { getSessionAccount } from "../../../lib/server/accounts/getSessionAccount.js";
import { createLobbyForAccount, listPublicLobbies } from "../../../lib/server/matches/lobbies.js";
import { readMatchRequestBody } from "../../../lib/server/matches/matchRequest.js";
import { writeMatchCredentialCookie } from "../../../lib/server/session/matchCredentialCookie.js";

export const lobbyErrorResponse = (error, fallback) =>
  NextResponse.json(
    { error: error?.message ?? fallback, ...(error?.code ? { code: error.code } : {}) },
    { status: error?.status ?? 500 }
  );

export const lobbyUnauthorizedResponse = () =>
  NextResponse.json({ error: "You must create or restore an account first." }, { status: 401 });

// Seat order is a fairness choice, not a rule: the host's seat is random.
const defaultPickHostSeat = (numPlayers) => String(Math.floor(Math.random() * numPlayers));

export const createLobbyCreateRoute =
  ({
    getSessionAccount: getSessionAccountImpl = getSessionAccount,
    createLobbyForAccount: createLobby = createLobbyForAccount,
    pickHostSeat = defaultPickHostSeat,
    now = () => new Date(),
  } = {}) =>
  async (request) => {
    try {
      const session = await getSessionAccountImpl({ cookieHeader: request.headers.get("cookie") ?? "" });
      if (!session?.account) return lobbyUnauthorizedResponse();
      const options = request.body === null ? {} : await readMatchRequestBody(request);
      const result = await createLobby({ account: session.account, options, pickHostSeat, now: now() });
      const response = NextResponse.json(result);
      writeMatchCredentialCookie(response, {
        matchID: result?.matchID,
        playerID: result?.playerID,
        credentials: result?.playerCredentials,
      });
      return response;
    } catch (error) {
      return lobbyErrorResponse(error, "Failed to create lobby");
    }
  };

export const createLobbyListRoute =
  ({ listPublicLobbies: list = listPublicLobbies, now = () => new Date() } = {}) =>
  async () => {
    try {
      return NextResponse.json(await list({ now: now() }));
    } catch (error) {
      return lobbyErrorResponse(error, "Failed to load lobbies");
    }
  };

export const POST = createLobbyCreateRoute();
export const GET = createLobbyListRoute();
