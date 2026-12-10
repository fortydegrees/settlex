import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createGuestAccount } from "../../lib/server/accounts/createGuestAccount.js";
import { transferAccountProfile } from "../../lib/server/accounts/transferAccountProfile.js";
import { createMatchForAccount } from "../../lib/server/matches/createMatchForAccount.js";
import { getArchivedMatchByMatchId } from "../../lib/server/matches/getArchivedMatchByMatchId.js";
import { getArchivedMatchRating } from "../../lib/server/matches/getArchivedMatchRating.js";
import { listPublicOpenMatches } from "../../lib/server/matches/listPublicOpenMatches.js";
import { getPublicProfile } from "../../lib/server/profiles/getPublicProfile.js";
import { getLeaderboard } from "../../lib/server/ratings/getLeaderboard.js";
import { archiveFinishedMatch } from "../archive/archiveFinishedMatch.js";

const url = process.env.RATINGS_POSTGRES_URL;

describe.skipIf(!url)("ratings through the real PostgreSQL archive", () => {
  let pool;
  const accountIds = [];
  const matchIds = [];

  beforeAll(() => { pool = new pg.Pool({ connectionString: url }); });

  afterAll(async () => {
    try {
      await pool.query("DELETE FROM public_matchmaking_matches WHERE match_id = ANY($1)", [matchIds]);
      await pool.query("DELETE FROM archived_matches WHERE bgio_match_id = ANY($1)", [matchIds]);
      await pool.query("DELETE FROM auth_users WHERE id = ANY($1)", [accountIds]);
    } finally {
      await pool.end();
    }
  });

  const createUser = async ({ guest = true } = {}) => {
    const id = randomUUID();
    accountIds.push(id);
    await pool.query("INSERT INTO auth_users (id, name, email) VALUES ($1, $1, $2)", [id, `${id}@example.invalid`]);
    if (guest) {
      await createGuestAccount({
        pool, accountId: id, username: `Test_${id.slice(0, 8)}`, avatarEmoji: "🎲", avatarColor: "sky",
      });
    }
    return id;
  };

  const createMatch = async ({
    players, reason = "victoryPoints", placed = true, setupData = {},
    publicMatchmaking = true, matchID = randomUUID(), finishedAt = Date.now(),
  }) => {
    matchIds.push(matchID);
    let createdSetup = setupData;
    if (publicMatchmaking) {
      await createMatchForAccount({
        pool, publicMatchmaking,
        account: { id: players[0], currentUsername: "P0" },
        setupData,
        fetchImpl: async (url, options) => {
          if (url.endsWith("/create")) {
            createdSetup = JSON.parse(options.body).setupData;
            return Response.json({ matchID });
          }
          if (url.endsWith("/join")) return Response.json({ playerCredentials: "local" });
          return Response.json({ matchID });
        },
      });
    }
    const winner = { winnerId: "0", reason };
    const liveRecord = {
      metadata: {
        createdAt: finishedAt - 30_000,
        updatedAt: finishedAt,
        setupData: createdSetup,
        players: players.map((accountId, id) => ({
          id, name: `P${id}`, data: { participantType: accountId ? "human" : "bot", accountId },
        })),
      },
      initialState: { G: { rulesetId: "duel" } },
      state: {
        ctx: { gameover: winner },
        G: { core: { gameOver: winner, buildingsByNodeId: placed ? { 1: { type: "settlement" } } : {} } },
      },
    };
    return {
      matchID,
      archive: (options = {}) => archiveFinishedMatch({
        pool, matchID, serverDb: { fetch: async () => liveRecord },
        convertNotation: async () => ({ status: "unavailable", errorCode: "unsupported" }),
        ...options,
      }),
    };
  };

  const readChanges = async (archivedMatchId) => (await pool.query(
    "SELECT * FROM rating_changes WHERE archived_match_id = $1 ORDER BY seat_id", [archivedMatchId],
  )).rows;

  it("records each side once even when the same terminal match is archived concurrently and retried", async () => {
    const players = await Promise.all([createUser(), createUser()]);
    const match = await createMatch({ players });
    const archived = await Promise.all(Array.from({ length: 6 }, () => match.archive()));
    expect(archived.filter((result) => result.archived)).toHaveLength(1);
    expect(new Set(archived.map((result) => result.archivedMatchId))).toHaveLength(1);
    const archive = await match.archive();
    expect(archive).toMatchObject({ archived: false, archivedMatchId: archived[0].archivedMatchId });
    const afterWipe = await match.archive({ serverDb: { fetch: async () => ({}) } });
    expect(afterWipe).toEqual({ archived: false, archivedMatchId: archive.archivedMatchId });
    const changes = await readChanges(archive.archivedMatchId);
    expect(changes.map((row) => Math.round(row.rating_after) - Math.round(row.rating_before))).toEqual([107, -107]);
    expect(changes.map((row) => row.rated_games_after)).toEqual([1, 1]);
    const rating = await getArchivedMatchRating(match.matchID, { pool });
    const replay = await getArchivedMatchByMatchId(match.matchID, { pool });
    expect(rating).toEqual({
      status: "rated",
      changes: [
        { seatId: "0", change: 107, rating: "1607?", games: 1, provisional: true, settled: false },
        { seatId: "1", change: -107, rating: "1393?", games: 1, provisional: true, settled: false },
      ],
    });
    expect(replay.ratingResult).toEqual(rating);
  });

  it("offers only a registered queue match to fresh matchmaking", async () => {
    const players = await Promise.all([createUser(), createUser()]);
    const registered = await createMatch({ players });
    const raw = await createMatch({ players, publicMatchmaking: false });
    const fakeList = [registered, raw].map(({ matchID }) => ({
      matchID,
      setupData: { matchKind: "public", modeId: "duel" },
      players: [{ id: 0, name: "Seeker" }, { id: 1 }],
    }));
    const matches = await listPublicOpenMatches({
      pool, modeId: "duel", registeredOnly: true,
      fetchImpl: async () => Response.json({ matches: fakeList }),
    });
    expect(matches.map(({ matchID }) => matchID)).toEqual([registered.matchID]);
  });

  it("serializes concurrent distinct matches sharing the same players", async () => {
    const players = await Promise.all([createUser(), createUser()]);
    const matches = await Promise.all([createMatch({ players }), createMatch({ players: [...players].reverse() })]);
    const results = await Promise.all(matches.map((match) => match.archive()));
    for (const player of players) {
      const { rows } = await pool.query(
        "SELECT * FROM rating_changes WHERE account_id = $1 ORDER BY id", [player],
      );
      expect(rows.map((row) => row.rated_games_after)).toEqual([1, 2]);
      expect(rows[1].rating_before).toBe(rows[0].rating_after);
      expect(rows[1].deviation_before).toBe(rows[0].deviation_after);
    }
    expect(results.every((result) => result.archived)).toBe(true);
  });

  it("rolls back the archive and both rating writes if a later archive write fails", async () => {
    const players = await Promise.all([createUser(), createUser()]);
    const match = await createMatch({ players });
    await expect(match.archive({
      chatMessages: [{ seq: 1, actorId: "0", messageText: "hello", createdAt: "invalid timestamp" }],
    })).rejects.toMatchObject({ code: "22007" });
    const failedArchive = await pool.query("SELECT id FROM archived_matches WHERE bgio_match_id = $1", [match.matchID]);
    const failedChanges = await pool.query("SELECT id FROM rating_changes WHERE account_id = ANY($1)", [players]);
    expect(failedArchive.rows).toEqual([]);
    expect(failedChanges.rows).toEqual([]);
    const retry = await match.archive();
    expect((await readChanges(retry.archivedMatchId)).map((row) => row.rated_games_after)).toEqual([1, 1]);
  });

  it("does not turn a historical archive into a rated game on retry", async () => {
    const players = await Promise.all([createUser(), createUser()]);
    const historical = await createMatch({ players, publicMatchmaking: false, finishedAt: Date.UTC(2025, 0, 1) });
    const original = await historical.archive();
    const later = await createMatch({ players, matchID: historical.matchID });
    const retry = await later.archive();
    expect(retry).toEqual({ archived: false, archivedMatchId: original.archivedMatchId });
    expect(await readChanges(original.archivedMatchId)).toEqual([]);
  });

  it("preserves the latest activity when an earlier result arrives late", async () => {
    const players = await Promise.all([createUser(), createUser()]);
    const latest = Date.UTC(2026, 11, 4, 10);
    const older = latest - 3_600_000;
    const first = await createMatch({ players, finishedAt: latest });
    const second = await createMatch({ players, finishedAt: older });
    await first.archive();
    const lateArchive = await second.archive();
    const [change] = await readChanges(lateArchive.archivedMatchId);
    expect(change.last_rated_at.getTime()).toBe(latest);
    expect(change.rated_at.getTime()).toBe(older);
    expect(change.rated_games_after).toBe(2);
  });

  it.each(["Resignation", "Disconnect Forfeit", "AFK Forfeit"])(
    "rates %s only after at least one settlement",
    async (reason) => {
      const players = await Promise.all([createUser(), createUser()]);
      const aborted = await createMatch({ players, reason, placed: false });
      const completed = await createMatch({ players, reason });
      expect(await readChanges((await aborted.archive()).archivedMatchId)).toEqual([]);
      expect(await readChanges((await completed.archive()).archivedMatchId)).toHaveLength(2);
      const { rows } = await pool.query(
        "SELECT match_kind, end_reason, summary_json->>'unratedReason' AS reason FROM archived_matches WHERE bgio_match_id = $1",
        [aborted.matchID],
      );
      expect(rows).toEqual([{ match_kind: "public", end_reason: reason, reason: "aborted" }]);
    },
  );

  it.each([
    ["raw public marker", { matchKind: "public" }, null],
    ["lobby", { matchKind: "lobby" }, "lobby"],
    ["bot", { matchKind: "bot_game" }, "bot_game"],
    ["scenario", { devScenarioState: {} }, "scenario"],
  ])("archives a %s without rating it", async (kind, setupData, expectedKind) => {
    const players = await Promise.all([createUser(), createUser()]);
    const match = await createMatch({ players, setupData, publicMatchmaking: false });
    const { archivedMatchId } = await match.archive();
    const { rows } = await pool.query("SELECT match_kind FROM archived_matches WHERE id = $1", [archivedMatchId]);
    expect(rows).toEqual([{ match_kind: expectedKind }]);
    expect(await readChanges(archivedMatchId)).toEqual([]);
  });

  it("preserves existing and in-flight guest ratings when claiming the profile", async () => {
    const players = await Promise.all([createUser(), createUser()]);
    const claimedId = await createUser({ guest: false });
    const first = await createMatch({ players });
    const inFlight = await createMatch({ players });
    const original = await first.archive();
    const username = `Test_${players[0].slice(0, 8)}`;
    const firstProfile = await getPublicProfile(username, { pool });
    const firstBoard = await getLeaderboard({ pool, viewerAccountId: players[0] });
    expect(firstProfile.rating).toMatchObject({
      accountId: players[0], claimed: false, label: "1607?", rank: null, ratedGames: 1,
    });
    expect(firstBoard.viewerRating).toMatchObject({ label: "1607?", rank: null, trend: { change: 107 } });

    await transferAccountProfile({ pool, fromAccountId: players[0], toAccountId: claimedId });
    expect((await getPublicProfile(username, { pool })).rating).toMatchObject({
      accountId: claimedId, claimed: true, label: "1607?", provisional: true,
      ratedGames: 1, trend: { change: 107 },
    });
    const next = await inFlight.archive();
    const firstChange = (await readChanges(original.archivedMatchId))[0];
    const nextChange = (await readChanges(next.archivedMatchId))[0];
    expect(firstChange.account_id).toBe(claimedId);
    expect(nextChange.account_id).toBe(claimedId);
    expect(nextChange.rating_before).toBe(firstChange.rating_after);
    expect(nextChange.rated_games_after).toBe(2);

    let finalMatch;
    for (let index = 0; index < 28; index += 1) {
      finalMatch = await createMatch({
        players: index % 2 === 0 ? [claimedId, players[1]] : [players[1], claimedId],
      });
      await finalMatch.archive();
    }
    const settledProfile = await getPublicProfile(username, { pool });
    const settledBoard = await getLeaderboard({ pool, viewerAccountId: claimedId });
    const finalResult = await getArchivedMatchRating(finalMatch.matchID, { pool });
    const finalChange = finalResult.changes.find(({ seatId }) => seatId === "1");
    expect(finalChange).toMatchObject({ games: 30, provisional: false });
    expect(finalChange.change).toBeLessThan(0);
    expect(settledProfile.rating).toMatchObject({
      accountId: claimedId, claimed: true, label: finalChange.rating, provisional: false, ratedGames: 30,
    });
    expect(settledProfile.rating.rank).toBeGreaterThan(0);
    expect(settledProfile.ratingRecords.rated).toEqual({ wins: 16, losses: 14 });
    expect(settledBoard.viewerRating).toMatchObject({
      label: finalChange.rating, rank: settledProfile.rating.rank, trend: settledProfile.rating.trend,
    });
    const expectedTrend = Number(finalChange.rating) - 1500;
    expect(settledBoard.viewerRating.trend.change).toBe(expectedTrend);
    expect(settledBoard.rows.concat(settledBoard.yourPlace ?? []).find(({ accountId }) => accountId === claimedId))
      .toMatchObject({ rating: Number(finalChange.rating), trend: { change: expectedTrend } });

    await pool.query("DELETE FROM auth_users WHERE id = $1", [claimedId]);
    const deleted = (await readChanges(next.archivedMatchId))[0];
    expect(deleted.account_id).toBeNull();
    expect(deleted.rating_after).toBe(nextChange.rating_after);
  });
});
