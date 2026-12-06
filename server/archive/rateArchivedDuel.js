import { newPlayerRating, rateDuel } from "@settlehex/game-core";

const resolveAccountIds = async (client, accountIds) => {
  const { rows } = await client.query(
    `
      SELECT candidate.id AS original_id, COALESCE(alias.account_id, account.id) AS account_id
      FROM unnest($1::text[]) AS candidate(id)
      LEFT JOIN claimed_guest_accounts alias ON alias.guest_account_id = candidate.id
      LEFT JOIN accounts account ON account.id = candidate.id
    `,
    [accountIds],
  );
  return new Map(rows.map(({ original_id, account_id }) => [original_id, account_id]));
};

export const resolveArchiveParticipants = async (client, participants) => {
  const originalIds = [...new Set(participants.map(({ accountId }) => accountId).filter(Boolean))];
  if (originalIds.length === 0) return participants;
  const initialIds = await resolveAccountIds(client, originalIds);

  // Lock the actual accounts in a shared order, even before their first rating.
  // A no-key lock serializes ratings while allowing foreign-key checks.
  const { rows } = await client.query(
    "SELECT id FROM accounts WHERE id = ANY($1::text[]) ORDER BY id FOR NO KEY UPDATE",
    [[...initialIds.values()].filter(Boolean)],
  );
  const lockedIds = new Set(rows.map(({ id }) => id));
  const finalIds = await resolveAccountIds(client, originalIds);
  if ([...finalIds.values()].some((id) => id && !lockedIds.has(id))) {
    // A concurrent claim moved an account between resolution and locking.
    // ArchiveManager retries the transaction with the new ID and lock order.
    throw new Error("A participant account moved during archiving");
  }

  return participants.map((participant) => ({
    ...participant,
    accountId: finalIds.get(participant.accountId) ?? null,
  }));
};

export const rateArchivedDuel = async ({ client, archivedMatchId, finishedAt, players, classification }) => {
  const { winnerAccountId, loserAccountId } = classification;
  const { rows } = await client.query(
    `
      SELECT DISTINCT ON (account_id)
        account_id, rating_after, deviation_after, volatility_after,
        rated_games_after, last_rated_at
      FROM rating_changes
      WHERE account_id = ANY($1::text[])
      ORDER BY account_id, id DESC
    `,
    [[winnerAccountId, loserAccountId]],
  );
  const current = new Map(rows.map((row) => [row.account_id, {
    rating: row.rating_after,
    deviation: row.deviation_after,
    volatility: row.volatility_after,
    ratedGames: row.rated_games_after,
    lastRatedAt: row.last_rated_at.getTime(),
  }]));
  const winner = current.get(winnerAccountId) ?? newPlayerRating();
  const loser = current.get(loserAccountId) ?? newPlayerRating();
  const at = Date.parse(finishedAt);
  const outcome = rateDuel({ winner, loser, at });

  for (const { seatId, accountId, result } of players) {
    const before = result === "win" ? winner : loser;
    const after = result === "win" ? outcome.winner : outcome.loser;
    // An older match may archive late. Preserve the latest played date for
    // inactivity without pretending this change occurred at a different time.
    const lastRatedAt = new Date(Math.max(at, before.lastRatedAt ?? at));

    await client.query(
      `
        INSERT INTO rating_changes (
          archived_match_id, seat_id, account_id, rated_at,
          rating_before, rating_after, deviation_before, deviation_after,
          volatility_before, volatility_after, rated_games_after, last_rated_at, last_rated_at_before
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
      `,
      [archivedMatchId, seatId, accountId, finishedAt, before.rating, after.rating,
        before.deviation, after.deviation, before.volatility, after.volatility, after.ratedGames, lastRatedAt,
        before.lastRatedAt == null ? null : new Date(before.lastRatedAt)],
    );
  }
};
