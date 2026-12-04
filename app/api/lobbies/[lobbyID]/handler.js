import { NextResponse } from "next/server";
import { isLobbyId, lobbyErrors } from "../../../../lib/shared/lobbyState.js";
import {
  getDefaultLobbyService,
  lobbyErrorResponse,
  readSessionAccount,
} from "../handler.js";

export const requireLobbyId = (value) => {
  if (!isLobbyId(value)) throw lobbyErrors.notFound();
  return value;
};

// Anyone with the link may look: visitors see the seats and settings, and a
// started lobby points them at the game to watch. A seated player's poll also
// tells the lobby they're still here.
export const createLobbyViewRoute =
  ({ getSessionAccount, getService = getDefaultLobbyService, now = () => new Date() } = {}) =>
  async (request, { params } = {}) => {
    try {
      const lobbyId = requireLobbyId((await params)?.lobbyID);
      const account = await readSessionAccount(request, getSessionAccount);
      const expectedAccount = request.headers.get("X-SettleHex-Account");
      if (expectedAccount && expectedAccount !== account?.id) throw lobbyErrors.accountChanged();
      return NextResponse.json(await getService().get({ lobbyId, account, now: now() }));
    } catch (error) {
      return lobbyErrorResponse(error, "Failed to load the lobby.");
    }
  };

export const GET = createLobbyViewRoute();
