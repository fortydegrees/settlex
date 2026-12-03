import { getPool } from "../db/getPool.js";
import {
  PROFILE_ACCOUNT_QUERY,
  PROFILE_SUMMARY_QUERY,
  buildProfileGamesQuery,
  normalizeOpponentFilter,
  toProfileGame,
  toProfileSummary,
  toPublicAccount,
} from "./profileGames.js";

export const GAME_HISTORY_PAGE_SIZE = 20;

const toPage = (value) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
};

const filteredTotal = (summary, opponents) =>
  opponents === "people" ? summary.people.games : opponents === "bots" ? summary.bots.games : summary.totalGames;

// One page of a player's finished games, newest first. Returns null for an
// unknown username. A page past the end returns no games, not an error.
export const getPlayerGameHistory = async (
  username,
  { pool = getPool(), page, opponents, pageSize = GAME_HISTORY_PAGE_SIZE } = {}
) => {
  if (!username) return null;

  const accountResult = await pool.query(PROFILE_ACCOUNT_QUERY, [username]);
  if (accountResult.rows.length === 0) return null;

  const account = accountResult.rows[0];
  const currentPage = toPage(page);
  const opponentFilter = normalizeOpponentFilter(opponents);
  const [summaryResult, gamesResult] = await Promise.all([
    pool.query(PROFILE_SUMMARY_QUERY, [account.id]),
    pool.query(
      buildProfileGamesQuery({ limitParam: "$2", offsetParam: "$3", opponentFilter }),
      [account.id, pageSize, (currentPage - 1) * pageSize]
    ),
  ]);
  const summary = toProfileSummary(summaryResult.rows[0]);
  const total = filteredTotal(summary, opponentFilter);

  return {
    account: toPublicAccount(account),
    summary,
    opponents: opponentFilter,
    page: currentPage,
    pageSize,
    total,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
    games: gamesResult.rows.map(toProfileGame),
  };
};
