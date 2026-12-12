import { NextResponse } from "next/server";
import { getPlayerGameHistory } from "../../../../../lib/server/profiles/getPlayerGameHistory.js";
import { decodeHistoryCursor } from "../../../../../lib/server/profiles/profileGames.js";
import { usernameFromParam } from "../../../../../lib/shared/username.js";

// Public, read-only: a player's finished games, a page at a time. Pass the
// previous page's `nextCursor` as `?cursor=` for the next one. The account's
// internal id stays on the server.
export const toPublicGameHistory = ({ account, summary, opponents, pageSize, total, games, hasMore, nextCursor }) => ({
  player: {
    username: account.currentUsername,
    avatarEmoji: account.avatarEmoji,
    avatarColor: account.avatarColor,
    joinedAt: account.createdAt,
  },
  summary,
  opponents,
  pageSize,
  total,
  games,
  hasMore,
  nextCursor,
});

export const createProfileGamesRoute =
  ({ getPlayerGameHistory: loadHistory = getPlayerGameHistory } = {}) =>
  async (request, { params } = {}) => {
    const username = usernameFromParam((await params)?.username);
    if (!username) {
      return NextResponse.json({ error: "username is required" }, { status: 400 });
    }
    const { searchParams } = new URL(request.url);
    const cursor = searchParams.get("cursor");
    const after = cursor == null ? null : decodeHistoryCursor(cursor);
    if (cursor != null && !after) {
      return NextResponse.json({ error: "Invalid cursor" }, { status: 400 });
    }
    try {
      const history = await loadHistory(username, {
        after,
        opponents: searchParams.get("opponents") ?? undefined,
      });
      if (!history) {
        return NextResponse.json({ error: "Player not found" }, { status: 404 });
      }
      return NextResponse.json(toPublicGameHistory(history));
    } catch {
      return NextResponse.json({ error: "Failed to load game history" }, { status: 500 });
    }
  };

export const GET = createProfileGamesRoute();
