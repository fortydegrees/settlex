import { getProfileRating, readRatingSnapshot } from "../ratings/getLeaderboard.js";
import { getPool } from "../db/getPool.js";
import {
  PROFILE_SUMMARY_QUERY,
  buildProfileGamesQuery,
  findProfileAccount,
  toProfileGame,
  toProfileSummary,
  toPublicAccount,
} from "./profileGames.js";

export const RECENT_FORM_LENGTH = 10;
export const RECENT_GAMES_SHOWN = 5;

export const getPublicProfile = async (
  username,
  { pool = getPool(), recentGamesLimit = RECENT_GAMES_SHOWN, at = Date.now() } = {}
) => {
  if (!username) {
    return null;
  }

  return readRatingSnapshot(pool, async client => {
    const account = await findProfileAccount(client, username);
    if (!account) {
      return null;
    }

    const formLength = Math.max(RECENT_FORM_LENGTH, recentGamesLimit);
    const summaryResult = await client.query(PROFILE_SUMMARY_QUERY, [account.id]);
    const recentResult = await client.query(buildProfileGamesQuery({ limitParam: "$2" }), [account.id, formLength]);
    const rating = await getProfileRating(client, account.id, at);
    const recent = recentResult.rows.map(toProfileGame);

    const record = summaryResult.rows[0] ?? {};
    return {
      rating,
      ratingRecords: {
        rated: { wins: record.rated_wins ?? 0, losses: record.rated_losses ?? 0 },
        bots: { wins: record.bot_wins ?? 0, losses: record.bot_losses ?? 0 },
        lobby: { wins: record.lobby_wins ?? 0, losses: record.lobby_losses ?? 0 },
      },
      account: toPublicAccount(account),
      summary: toProfileSummary(summaryResult.rows[0]),
      // Newest first. Games without a winner are left out of form.
      recentForm: recent
        .slice(0, RECENT_FORM_LENGTH)
        .map((game) => game.result)
        .filter(Boolean),
      recentGames: recent.slice(0, recentGamesLimit),
    };
  });
};
