import { getPool } from "../db/getPool.js";
import {
  PROFILE_SUMMARY_QUERY,
  buildProfileGamesQuery,
  findProfileAccount,
  historyCursorOf,
  normalizeOpponentFilter,
  toProfileGame,
  toProfileSummary,
  toPublicAccount,
} from "./profileGames.js";

export const GAME_HISTORY_PAGE_SIZE = 20;

const filteredTotal = (summary, opponents) =>
  opponents === "people" ? summary.people.games : opponents === "bots" ? summary.bots.games : summary.totalGames;

// One page of a player's finished games, newest first. Returns null for an
// unknown username. `after` is a decoded cursor ({ finishedAt, id }, from
// decodeHistoryCursor) for the page after that game; without it, the newest
// page. Games finished since the first page don't shift later pages.
//
// `hasMore` comes from reading one game past the page; `total` is the
// count when this page was read, for "Showing 20 of 120" only.
export const getPlayerGameHistory = async (
  username,
  { pool = getPool(), after = null, opponents, pageSize = GAME_HISTORY_PAGE_SIZE } = {}
) => {
  if (!username) return null;

  const account = await findProfileAccount(pool, username);
  if (!account) return null;

  const opponentFilter = normalizeOpponentFilter(opponents);
  const gamesParams = after ? [account.id, pageSize + 1, after.finishedAt, after.id] : [account.id, pageSize + 1];
  const [summaryResult, gamesResult] = await Promise.all([
    pool.query(PROFILE_SUMMARY_QUERY, [account.id]),
    pool.query(
      buildProfileGamesQuery({ limitParam: "$2", afterParams: after ? ["$3", "$4"] : null, opponentFilter }),
      gamesParams
    ),
  ]);
  const summary = toProfileSummary(summaryResult.rows[0]);
  const rows = gamesResult.rows.slice(0, pageSize);
  const hasMore = gamesResult.rows.length > pageSize;

  return {
    account: toPublicAccount(account),
    summary,
    opponents: opponentFilter,
    pageSize,
    total: filteredTotal(summary, opponentFilter),
    games: rows.map(toProfileGame),
    hasMore,
    nextCursor: hasMore ? historyCursorOf(rows[rows.length - 1]) : null,
  };
};
