import { describe, expect, it, vi } from "vitest";
import { createMatchCreateRoute } from "../../../app/api/matches/create/handler.js";
import { createMatchJoinRoute } from "../../../app/api/matches/join/handler.js";
import { createMatchLeaveRoute } from "../../../app/api/matches/leave/handler.js";
import { createMatchDetailsRoute } from "../../../app/api/matches/[matchID]/handler.js";
import { getLiveMatch } from "../matches/getLiveMatch.js";
import { joinMatchForAccount } from "../matches/joinMatchForAccount.js";
import { leaveMatchForAccount } from "../matches/leaveMatchForAccount.js";

import { createChallengeAcceptRoute } from "../../../app/api/challenges/[matchID]/accept/handler.js";
import { createChallengeCancelRoute } from "../../../app/api/challenges/[matchID]/cancel/handler.js";
import { createChallengeDetailsRoute } from "../../../app/api/challenges/[matchID]/handler.js";
import { createMatchAlertAnnouncePostRoute } from "../../../app/api/match-alerts/announce/handler.js";

const account = { id: "account", currentUsername: "Ada" };
const session = async () => ({ account });
const request = raw => new Request("http://localhost/api/matches", {
  method: "POST", headers: { "Content-Type": "application/json" }, body: raw,
});
const create = () => {
  const createMatch = vi.fn(async () => ({ matchID: "game_1" }));
  return { createMatch, post: createMatchCreateRoute({
    getSessionAccount: session, createMatchForAccount: createMatch, createBotMatchForAccount: createMatch,
    isBotEnabled: () => true,
  }) };
};

describe("public match creation options", () => {
  it.each([
    { modeId: "duel", numPlayers: 2 },
    { modeId: "standard-3p", numPlayers: 3 },
    { modeId: "standard-4p", numPlayers: 4 },
    { numPlayers: "3" },
  ])("accepts supported mode/count metadata %j", async payload => {
    const { post, createMatch } = create();
    expect((await post(request(JSON.stringify(payload)))).status).toBe(200);
    expect(createMatch).toHaveBeenCalledWith(expect.objectContaining({ numPlayers: Number(payload.numPlayers) }));
  });

  it("preserves custom board and game options in development", async () => {
    const options = { modeId: "duel", rulesetId: "standard", boardConfig: { specId: "standard-4p" },
      gameSettings: { showYearOfPlentyBankCounts: true } };
    const { post, createMatch } = create();
    expect((await post(request(JSON.stringify({ setupData: options })))).status).toBe(200);
    expect(createMatch).toHaveBeenCalledWith(expect.objectContaining({ setupData: options }));
  });

  it.each([
    { modeId: "rapid" }, { numPlayers: 1 }, { numPlayers: 5 }, { numPlayers: "three" },
    { setupData: { rulesetId: "rapid" } }, { setupData: { boardSourceId: "missing-board" } },
    { matchKind: "bot_game" }, { friendChallenge: {} },
    { setupData: { matchKind: "bot_game" } }, { setupData: { friendChallenge: {} } },
    { setupData: { botKey: "settlegraph-v2" } }, { setupData: [] },
    { modeId: "standard-3p", opponentType: "bot" },
    { setupData: { devScenarioState: { title: "example" } } },
  ])("returns a client error before opening a game for unsupported input %j", async payload => {
    const { post, createMatch } = create();
    expect((await post(request(JSON.stringify(payload)))).status).toBe(400);
    expect(createMatch).not.toHaveBeenCalled();
  });
});

describe("lobby match and seat identifiers", () => {
  it.each([createMatchCreateRoute, createMatchJoinRoute, createMatchLeaveRoute])("reports unreadable JSON as a client error", async route => {
    const post = route({ getSessionAccount: session });
    expect((await post(request("{"))).status).toBe(400);
  });

  it.each([createMatchJoinRoute, createMatchLeaveRoute])("validates the seat and match before taking a lock", async route => {
    const lock = vi.fn();
    const post = route({ getSessionAccount: session, withMatchMutationLock: lock });
    for (const payload of [{ matchID: "two words", playerID: "1" }, { matchID: "room_2", playerID: "5" }]) {
      expect((await post(request(JSON.stringify(payload)))).status).toBe(400);
    }
    expect(lock).not.toHaveBeenCalled();
  });

  it.each([createChallengeAcceptRoute, createChallengeCancelRoute])("rejects an invalid challenge ID before acquiring its lock", async route => {
    const lock = vi.fn();
    const post = route({ getSessionAccount: session, withMatchMutationLock: lock });
    const response = await post(request("{}"), { params: { matchID: "two words" } });
    expect(response.status).toBe(400);
    expect(lock).not.toHaveBeenCalled();
  });

  it("applies the live ID contract to invite lookup and alert announcements", async () => {
    const getLiveMatch = vi.fn();
    const announceWaitingDuel = vi.fn();
    const details = createChallengeDetailsRoute({ getLiveMatch });
    const announce = createMatchAlertAnnouncePostRoute({ getSessionAccount: session, announceWaitingDuel });
    expect((await details(null, { params: { matchID: "two words" } })).status).toBe(400);
    expect((await announce(request(JSON.stringify({ matchID: "two words" })))).status).toBe(400);
    expect(getLiveMatch).not.toHaveBeenCalled();
    expect(announceWaitingDuel).not.toHaveBeenCalled();
  });

  it("accepts an empty cancellation body for an expired invite and rejects unreadable JSON", async () => {
    const lock = vi.fn(({ run }) => run());
    const post = createChallengeCancelRoute({
      getSessionAccount: session, withMatchMutationLock: lock, getLiveMatch: async () => ({}),
    });
    const context = { params: { matchID: "old_invite" } };
    expect((await post(request(undefined), context)).status).toBe(200);
    expect((await post(request("{"), context)).status).toBe(400);
    expect(lock).toHaveBeenCalledTimes(1);
  });

  it("keeps unsupported match identifiers out of the upstream lobby", async () => {
    const fetchImpl = vi.fn(async () => Response.json({}));
    const options = { fetchImpl, matchID: "two words", account, playerID: 0, credentials: "seat" };
    for (const operation of [getLiveMatch, joinMatchForAccount, leaveMatchForAccount]) {
      await expect(operation(options)).rejects.toMatchObject({ status: 400 });
    }
    const route = createMatchDetailsRoute({ fetchImpl });
    expect((await route(null, { params: { matchID: "two words" } })).status).toBe(400);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("loads a normal generated ID as a single lobby URL segment", async () => {
    const fetchImpl = vi.fn(async () => Response.json({ matchID: "AB-12_cd" }));
    const result = await getLiveMatch({ fetchImpl, baseUrl: "http://lobby:8080", matchID: "AB-12_cd" });
    expect(result.matchID).toBe("AB-12_cd");
    expect(fetchImpl.mock.calls[0][0]).toBe("http://lobby:8080/games/catan/AB-12_cd");
  });
});
