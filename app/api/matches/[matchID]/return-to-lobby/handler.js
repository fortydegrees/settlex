import { NextResponse } from "next/server";
import { getDefaultLobbyService, lobbyErrorResponse, readSessionAccount } from "../../../lobbies/handler.js";
import { requireMatchID } from "../../../../../lib/server/matches/matchRequest.js";

export async function POST(request, { params }) {
  try {
    const matchID = requireMatchID((await params).matchID);
    const account = await readSessionAccount(request);
    const lobbyId = account
      ? await getDefaultLobbyService().returnFromMatch({ account, matchID, now: new Date() })
      : null;
    return NextResponse.json({ lobbyId });
  } catch (error) {
    return lobbyErrorResponse(error, "Couldn’t return to the lobby. Try again.");
  }
}
