import { NextResponse } from "next/server";
import { getSessionAccount } from "../../../lib/server/accounts/getSessionAccount.js";
import { createLobbyService } from "../../../lib/server/lobbies/lobbyService.js";
import { readMatchRequestBody } from "../../../lib/server/matches/matchRequest.js";

export const lobbyErrorResponse = (error, fallback) =>
  NextResponse.json(
    { error: error?.status ? error.message : fallback, ...(error?.code ? { code: error.code } : {}) },
    { status: error?.status ?? 500 }
  );

export const lobbyUnauthorizedResponse = () =>
  NextResponse.json({ error: "You must create or restore an account first." }, { status: 401 });

let defaultService;
export const getDefaultLobbyService = () => {
  defaultService ??= createLobbyService();
  return defaultService;
};

export const readSessionAccount = async (request, getSessionAccountImpl = getSessionAccount) =>
  (await getSessionAccountImpl({ cookieHeader: request.headers.get("cookie") ?? "" }))?.account ?? null;

export const createLobbyCreateRoute =
  ({ getSessionAccount: getSessionAccountImpl, getService = getDefaultLobbyService, now = () => new Date() } = {}) =>
  async (request) => {
    try {
      const account = await readSessionAccount(request, getSessionAccountImpl);
      if (!account) return lobbyUnauthorizedResponse();
      const options = request.body === null ? {} : await readMatchRequestBody(request);
      return NextResponse.json(await getService().create({ account, options, now: now() }));
    } catch (error) {
      return lobbyErrorResponse(error, "Failed to create the lobby.");
    }
  };

export async function readLobbyDirectory(service, account, now) {
  const [publicLists, mine] = await Promise.all([
    service.listPublic({ now }),
    service.listAccountRooms({ account, now }),
  ]);
  const ids = new Set(mine.map((room) => room.id));
  return { ...publicLists, open: publicLists.open.filter((room) => !ids.has(room.id)), mine };
}

export const createLobbyListRoute =
  ({ getSessionAccount: getSessionAccountImpl, getService = getDefaultLobbyService, now = () => new Date() } = {}) =>
  async (request) => {
    try {
      const account = await readSessionAccount(request, getSessionAccountImpl);
      const lists = await readLobbyDirectory(getService(), account, now());
      return NextResponse.json(lists, { headers: {
        "Cache-Control": "private, no-store",
        ...(account && { "X-SettleHex-Account": account.id }),
      } });
    } catch (error) {
      return lobbyErrorResponse(error, "Failed to load lobbies.");
    }
  };

export const POST = createLobbyCreateRoute();
export const GET = createLobbyListRoute();
