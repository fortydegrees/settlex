import { NextResponse } from "next/server";
import { lobbyErrors } from "../../../../../lib/shared/lobbyState.js";
import { readMatchRequestBody } from "../../../../../lib/server/matches/matchRequest.js";
import { writeMatchCredentialCookie } from "../../../../../lib/server/session/matchCredentialCookie.js";
import {
  getDefaultLobbyService,
  lobbyErrorResponse,
  lobbyUnauthorizedResponse,
  readSessionAccount,
} from "../../handler.js";
import { requireLobbyId } from "../handler.js";

// POST /api/lobbies/:lobbyID/:action. Every action acts as the signed-in
// account; the lobby service decides what that account may do.
const ACTIONS = {
  remove: { body: true, run: (service, args, body) => service.remove({ ...args, seatKey: body?.seatKey }) },
  presence: { body: true, run: (service, args, body) => service.pagePresence({
    ...args, seatKey: body?.seatKey, pageId: body?.pageId, open: body?.open,
  }) },
  chat: { body: true, run: (service, args, body) => service.sendMessage({ ...args, text: body?.text, requestId: body?.requestId, retryAfter: body?.retryAfter }) },
  arrive: { run: (service, args) => service.join({ ...args, spectateIfFull: true }) },
  rejoin: { run: (service, args) => service.join({ ...args, spectateIfFull: true, rejoin: true }) },
  join: { run: (service, args) => service.join(args) },
  leave: { departure: true, run: (service, args, body) => service.leave({ ...args, seatKey: body?.seatKey }) },
  close: { departure: true, run: (service, args) => service.close(args) },
  settings: { body: true, run: (service, args, body) => service.configure({ ...args, patch: body }) },
  seat: { body: true, run: (service, args, body) => service.updateSeat({ ...args, patch: body }) },
  readiness: { run: (service, args) => service.start({ ...args, checkOnly: true }) },
  start: { run: (service, args) => service.start(args) },
  enter: { run: (service, args) => service.enter(args) },
};

export const createLobbyActionRoute =
  ({ getSessionAccount, getService = getDefaultLobbyService, now = () => new Date() } = {}) =>
  async (request, { params } = {}) => {
    try {
      const resolved = await params;
      const action = Object.hasOwn(ACTIONS, resolved?.action) ? ACTIONS[resolved.action] : null;
      if (!action) return NextResponse.json({ error: "Unknown lobby action." }, { status: 404 });
      const lobbyId = requireLobbyId(resolved?.lobbyID);
      const account = await readSessionAccount(request, getSessionAccount);
      if (!account) return lobbyUnauthorizedResponse();
      const expectedAccount = request.headers.get("X-SettleHex-Account");
      if (expectedAccount && expectedAccount !== account.id) throw lobbyErrors.accountChanged();
      const body = action.body || (action.departure && request.body !== null) ? await readMatchRequestBody(request) : undefined;
      if ((action.departure || resolved.action === "chat") && body?.accountId != null && body.accountId !== account.id) {
        throw lobbyErrors.accountChanged();
      }
      const result = await action.run(getService(), { lobbyId, account, now: now() }, body);
      const response = NextResponse.json(result);
      // Starting or entering a game hands this player their seat in it.
      if (result?.game?.credentials) writeMatchCredentialCookie(response, result.game);
      return response;
    } catch (error) {
      return lobbyErrorResponse(error, "That didn't work. Try again.");
    }
  };

export const POST = createLobbyActionRoute();
