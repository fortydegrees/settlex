import { getPool } from "../db/getPool.js";
import {
  PROFILE_ACCOUNT_QUERY,
  PROFILE_SUMMARY_QUERY,
  buildProfileGamesQuery,
  toProfileGame,
  toProfileSummary,
  toPublicAccount,
} from "./profileGames.js";

export const RECENT_FORM_LENGTH = 10;
export const RECENT_GAMES_SHOWN = 5;

export const getPublicProfile = async (
  username,
  { pool = getPool(), recentGamesLimit = RECENT_GAMES_SHOWN } = {}
) => {
  if (!username) {
    return null;
  }

  const accountResult = await pool.query(PROFILE_ACCOUNT_QUERY, [username]);
  if (accountResult.rows.length === 0) {
    return null;
  }

  const account = accountResult.rows[0];
  const formLength = Math.max(RECENT_FORM_LENGTH, recentGamesLimit);
  const [summaryResult, recentResult] = await Promise.all([
    pool.query(PROFILE_SUMMARY_QUERY, [account.id]),
    pool.query(buildProfileGamesQuery({ limitParam: "$2" }), [account.id, formLength]),
  ]);
  const recent = recentResult.rows.map(toProfileGame);

  return {
    account: toPublicAccount(account),
    summary: toProfileSummary(summaryResult.rows[0]),
    // Newest first. Games without a winner are left out of form.
    recentForm: recent
      .slice(0, RECENT_FORM_LENGTH)
      .map((game) => game.result)
      .filter(Boolean),
    recentGames: recent.slice(0, recentGamesLimit),
  };
};
