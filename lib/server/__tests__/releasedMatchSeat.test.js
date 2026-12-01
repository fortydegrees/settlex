import { describe, expect, it } from "vitest";
import { createMatchLeaveRoute } from "../../../app/api/matches/leave/handler.js";
import { validateWaitingDuel } from "../matchAlerts/announceWaitingDuel.js";
import { canResumePausedMatch, getHumanAccountsAfterJoin } from "../matchAlerts/humanMatchAlertPause.js";
import { resolveFriendChallengeState } from "../matches/friendChallenge.js";
import { listPublicOpenMatches } from "../matches/listPublicOpenMatches.js";
import { findMatchmakingMutationSeats } from "../matches/matchmakingMutation.js";

const requestId = "r".repeat(48);
// boardgame.io removes the live name and credential on leave, but retains data.
const match = {
  matchID: "duel",
  setupData: { modeId: "duel" },
  players: [
    { id: 0, name: "Ada", data: { participantType: "human", accountId: "ada" } },
    { id: 1, data: { participantType: "human", accountId: "bea", usernameSnapshot: "Bea", matchmakingRequestId: requestId } },
  ],
};

describe("a duel after one player leaves", () => {
  it("lists the available seat and omits finished tables", async () => {
    const finished = { ...match, matchID: "finished", gameover: { winner: "0" } };
    const matches = await listPublicOpenMatches({
      fetchImpl: async () => Response.json({ matches: [match, finished] }),
    });
    expect(matches.map(({ matchID }) => matchID)).toEqual(["duel"]);
  });

  it("excludes the released seat from the former player's recovery results", async () => {
    const seats = await findMatchmakingMutationSeats({
      accountId: "bea", requestId,
      fetchImpl: async () => Response.json({ matches: [match] }),
    });
    expect(seats).toEqual([]);
  });

  it("allows the remaining player to cancel matchmaking", async () => {
    const leave = createMatchLeaveRoute({
      getSessionAccount: async () => ({ account: { id: "ada" } }),
      withMatchMutationLock: async ({ run }) => run(),
      getLiveMatch: async () => match,
      leaveMatchForAccount: async ({ playerID }) => ({ left: true, playerID }),
    });
    const response = await leave(new Request("http://localhost/api/matches/leave", {
      method: "POST",
      body: JSON.stringify({ matchID: "duel", playerID: "0", credentials: "current", intent: "matchmaking_cancel" }),
    }));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ left: true, playerID: "0" });
  });

  it("allows the remaining seeker to announce the open seat", () => {
    expect(validateWaitingDuel({
      liveMatch: match, matchID: "duel", seekerAccountId: "ada",
    })).toMatchObject({ valid: true, reason: "waiting" });
  });

  it("resumes alerts and reserves the new pair's preferences when someone joins", async () => {
    expect(await canResumePausedMatch({ matchID: "duel", getLiveMatchImpl: async () => match })).toBe(true);
    expect(getHumanAccountsAfterJoin({
      liveMatch: match, joiningAccountId: "chris", joiningPlayerId: "1",
    })).toEqual(["ada", "chris"]);
  });

  it("expires a friend invite when its inviter has left", () => {
    const challenge = {
      ...match,
      setupData: {
        ...match.setupData, matchKind: "friend_challenge",
        friendChallenge: { inviterSeatId: "1", inviterAccountId: "bea" },
      },
    };
    expect(resolveFriendChallengeState(challenge).status).toBe("expired");
  });
});
