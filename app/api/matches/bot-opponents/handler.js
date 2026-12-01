import { NextResponse } from "next/server";
import { getSessionAccount } from "../../../../lib/server/accounts/getSessionAccount.js";
import { listBotOpponents } from "../../../../lib/server/matches/botMatch.js";

export const createBotOpponentsRoute =
  ({ getSessionAccount: getSessionAccountImpl = getSessionAccount } = {}) =>
  async (request) => {
    const session = await getSessionAccountImpl({
      cookieHeader: request.headers.get("cookie") ?? "",
    });
    return NextResponse.json(
      { opponents: listBotOpponents(session?.account?.id) },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  };

export const GET = createBotOpponentsRoute();
