import { NextResponse } from "next/server";
import { getPlayerGameHistory } from "../../../../../lib/server/profiles/getPlayerGameHistory.js";

// Public, read-only: one page of a player's finished games. The account's
// internal id stays on the server.
export const toPublicGameHistory = ({ account, summary, opponents, page, pageSize, total, pageCount, games }) => ({
  player: {
    username: account.currentUsername,
    avatarEmoji: account.avatarEmoji,
    avatarColor: account.avatarColor,
    joinedAt: account.createdAt,
  },
  summary,
  opponents,
  page,
  pageSize,
  total,
  pageCount,
  games,
});

export const createProfileGamesRoute =
  ({ getPlayerGameHistory: loadHistory = getPlayerGameHistory } = {}) =>
  async (request, { params } = {}) => {
    const username = (await params)?.username;
    if (!username) {
      return NextResponse.json({ error: "username is required" }, { status: 400 });
    }
    try {
      const { searchParams } = new URL(request.url);
      const history = await loadHistory(username, {
        page: searchParams.get("page") ?? undefined,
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
