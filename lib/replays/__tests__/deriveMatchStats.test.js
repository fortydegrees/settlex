import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildReplayGameScreenProps } from "../../../app/_features/replay/replayGameScreenProps.js";
import { buildReplayTimeline } from "../../../app/_features/replay/replayTimeline.js";
import placementReplay from "../../server/__tests__/fixtures/placementReplay.json";
import { buildReplayFrames } from "../../server/replays/buildReplayFrames.js";
import { buildNotationReplayFile } from "../notationReplay.js";

const participants = [
  { seatId: "0", usernameSnapshot: "Oak", avatarColorSnapshot: "white" },
  { seatId: "1", usernameSnapshot: "Juniper", avatarColorSnapshot: "blue" },
];
const match = {
  startedAt: "2026-12-01T13:00:00.000Z",
  finishedAt: "2026-12-01T13:24:04.000Z",
  winnerSeatId: "0",
};

const settlement = (ownerId) => ({ ownerId, type: "settlement" });
const city = (ownerId) => ({ ownerId, type: "city" });
const row = (type, actorId, data = {}) => ({ type, actorId, data });
const land = (id, number, nodes) => ({ type: "Land", tile: { id, number, resource: "Wood", nodes } });

// A compact archive fixture with the same cumulative logs and action batches
// produced by the live reducer. Setup turns count in the native controller.
function makeArchive() {
  const tiles = [land(41, 8, [1, 2]), land(42, 5, [1]), land(43, 6, [1, 2])];
  const core = {
    phase: "placement",
    players: ["0", "1"],
    playerStateById: { "0": { devCards: [], resources: [] }, "1": { devCards: [], resources: [] } },
    ruleset: { bank: { finite: false } },
    bank: { resources: [] },
    buildingsByNodeId: { 1: settlement("0"), 2: settlement("1") },
    awards: { longestRoadOwnerId: null, largestArmyOwnerId: null },
    robberTileId: 41,
  };
  const frames = [];
  let gameLog = [];
  const act = ({ turn, nextTurn = turn, phase = "main", rows = [], change } = {}) => {
    change?.(core);
    core.phase = phase === "placement" ? "placement" : "normal";
    gameLog = [...gameLog, ...rows.map((entry, index) => ({ ...entry, turn, phase, id: gameLog.length + index + 1 }))];
    frames.push({ index: frames.length, state: { G: { core: structuredClone(core), tiles, gameLog }, ctx: { turn: nextTurn, phase } } });
  };
  return { frames, act };
}

function playedArchive() {
  const { frames, act } = makeArchive();
  act({ turn: 4, phase: "placement" });
  act({ turn: 4, phase: "placement", rows: [row("build:settlement", "0", { initialPlacement: true }), row("resource:gain", "0", { resources: { Ore: 1 } })], change: (core) => { core.buildingsByNodeId[3] = settlement("0"); } });
  act({ turn: 5, rows: [row("phase:main", "system")] });
  act({ turn: 5, rows: [row("roll", "0", { total: 8 }), row("resource:gain", "0", { resources: { Wood: 1 } }), row("resource:gain", "1", { resources: { Sheep: 2 } })] });
  act({ turn: 5, rows: [row("dev:play", "0", { cardType: "yearOfPlenty" }), row("resource:gain", "0", { resources: { Ore: 2 } })] });
  act({ turn: 5, rows: [row("build:city", "0")], change: (core) => { core.buildingsByNodeId[1] = city("0"); } });
  act({ turn: 5, rows: [row("build:settlement", "0")], change: (core) => { core.buildingsByNodeId[4] = settlement("0"); } });
  for (const [cardType, data] of [["knight", {}], ["knight", { cardType: "knight" }], ["victoryPoint", { cardType: "victoryPoint" }]]) {
    act({ turn: 5, rows: [row("dev:buy", "0", data)], change: (core) => { core.playerStateById[0].devCards.push(cardType); } });
  }
  act({ turn: 5, rows: [row("build:road", "0"), row("award:longestRoad", "0")], change: (core) => { core.awards.longestRoadOwnerId = "0"; } });
  act({ turn: 5, nextTurn: 6, rows: [row("turn:end", "0")] });
  act({ turn: 6, rows: [row("roll", "1", { total: 7 })] });
  act({ turn: 6, rows: [row("discard", "0", { resources: { Wood: 2, Brick: 1 } })] });
  act({ turn: 6, rows: [row("robber:move", "1"), row("robber:steal", "1", { victimId: 0 })], change: (core) => { core.robberTileId = 42; } });
  act({ turn: 6, rows: [row("dev:monopolyResult", "1", { amountStolen: 5, resource: "Wood" })] });
  act({ turn: 6, rows: [row("build:road", "1"), row("award:longestRoad", "1", { previousOwnerId: "0" })], change: (core) => { core.awards.longestRoadOwnerId = "1"; } });
  act({ turn: 6, nextTurn: 7, rows: [row("turn:end", "1")] });
  act({ turn: 7, rows: [row("dev:play", "0", { cardType: "knight" }), row("award:largestArmy", "0")], change: (core) => { core.playerStateById[0].devCards.shift(); core.awards.largestArmyOwnerId = "0"; } });
  act({ turn: 7, rows: [row("robber:move", "0")], change: (core) => { core.robberTileId = 43; } });
  act({ turn: 7, rows: [row("robber:steal", "0", { victimId: "1" })] });
  act({ turn: 7, rows: [row("roll", "0", { total: 6 }), row("resource:gain", "0", { resources: { Ore: 2 } })] });
  act({ turn: 7, rows: [row("build:road", "0"), row("award:longestRoad", "0", { previousOwnerId: "1" })], change: (core) => { core.awards.longestRoadOwnerId = "0"; } });
  act({ turn: 7, rows: [row("build:city", "0"), row("game:over", "0", { reason: "victoryPoints", winnerId: "0" })], change: (core) => { core.buildingsByNodeId[4] = city("0"); core.gameOver = { winnerId: "0", reason: "victoryPoints" }; } });
  return frames;
}

async function derive(frames, { archiveMatch = match, seats = participants } = {}) {
  const { deriveMatchStats } = await import("../deriveMatchStats.js");
  const timeline = buildReplayTimeline({ frames, participants: seats });
  return { stats: deriveMatchStats({ match: archiveMatch, participants: seats, frames, timeline }), timeline };
}

describe("deriveMatchStats", () => {
  it("reconstructs a missing award only at a matching move and never duplicates a logged award", async () => {
    const { frames, act } = makeArchive();
    act({ turn: 1 });
    act({ turn: 1, rows: [row("build:road", "0")], change(core) { core.awards.longestRoadOwnerId = "0"; } });
    act({ turn: 2, rows: [row("dev:play", "1", { cardType: "knight" })],
      change(core) { core.awards.largestArmyOwnerId = "1"; } });
    act({ turn: 2, rows: [row("build:road", "1"), row("award:longestRoad", "1")],
      change(core) { core.awards.longestRoadOwnerId = "1"; } });
    act({ turn: 3, rows: [row("build:road", "1")], change(core) { core.awards.longestRoadOwnerId = "0"; } });
    const { stats, timeline } = await derive(frames);
    expect(stats.keyMoments.map(({ kind, playerId, eventIndex }) => [kind, playerId, timeline.events[eventIndex].logEntry.type]))
      .toEqual([["longestRoad", "0", "build:road"], ["largestArmy", "1", "dev:play"], ["longestRoad", "1", "award:longestRoad"]]);
  });

  it.each([["Game ended", 2, "winningBuild"], ["Game ended", 15, "firstCity"], ["Resignation", 2, "firstCity"]])(
    "verifies a late %s against a target of %i before marking the winning move", async (reason, target, expected) => {
      const { frames, act } = makeArchive();
      act({ turn: 1, change(core) { core.ruleset.victoryPointsToWin = target; } });
      act({ turn: 1, rows: [row("build:city", "0")], change(core) { core.buildingsByNodeId[1] = city("0"); } });
      act({ turn: 1, rows: [row("game:over", "0", { winnerId: "0", reason })] });
      const { stats, timeline } = await derive(frames);
      expect(stats.keyMoments[0].kind).toBe(expected);
      expect(timeline.events[stats.keyMoments[0].eventIndex].logEntry.type).toBe("build:city");
    });

  it("derives the final point sources and full-information turn history", async () => {
    const { stats } = await derive(playedArchive());
    expect(stats).toMatchObject({ turns: 3, durationMs: 1_444_000, winnerId: "0", finishReason: "victoryPoints", endedAt: match.finishedAt });
    expect(stats.players[0]).toMatchObject({
      id: "0", name: "Oak", color: "white", score: 10,
      points: { settlements: 1, cities: 4, longestRoad: 2, largestArmy: 2, victoryCards: 1 },
      pointsByTurn: [{ turn: 1, points: 7 }, { turn: 2, points: 5 }, { turn: 3, points: 10 }],
    });
    expect(stats.players[1]).toMatchObject({
      score: 1, pointsByTurn: [{ turn: 1, points: 1 }, { turn: 2, points: 3 }, { turn: 3, points: 1 }],
    });
  });

  it("resolves conflicting seat colors in board order even if participants arrive out of order", async () => {
    const seats = [participants[1], participants[0]].map((player) => ({ ...player, avatarColorSnapshot: "blue" }));
    const { stats } = await derive(playedArchive(), { seats });
    expect(stats.players.map(({ id, color }) => ({ id, color }))).toEqual([
      { id: "1", color: "red" },
      { id: "0", color: "royal" },
    ]);
  });

  it("separates production, discards, robber blocking, and theft causes", async () => {
    const { stats } = await derive(playedArchive());
    expect(stats.players[0]).toMatchObject({ sevensRolled: 0, robbedOnSeven: 1, robbedByKnight: 0, discarded: 3, blockedByRobber: 3, fromDiceTotal: 3,
      fromDice: { Wood: 1, Brick: 0, Sheep: 0, Wheat: 0, Ore: 2 } });
    expect(stats.players[1]).toMatchObject({ sevensRolled: 1, robbedOnSeven: 0, robbedByKnight: 1, discarded: 0, blockedByRobber: 2, fromDiceTotal: 2,
      fromDice: { Wood: 0, Brick: 0, Sheep: 2, Wheat: 0, Ore: 0 } });
    expect(stats.dice.map(({ count }) => count)).toEqual([0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0]);
    expect(stats.dice[0]).toEqual({ total: 2, count: 0, expected: 3 / 36 });
    expect(stats.dice[5]).toEqual({ total: 7, count: 1, expected: 18 / 36 });
  });

  it("recovers old purchases and matches plays to earlier cards of the same type", async () => {
    const { stats, timeline } = await derive(playedArchive());
    expect(stats.players[0].devCards).toMatchObject([
      { turn: 1, cardType: "knight", held: false },
      { turn: 1, cardType: "knight", held: true },
      { turn: 1, cardType: "victoryPoint", held: true },
    ]);
    expect(stats.players[0].devCards.map(({ eventIndex }) => timeline.events[eventIndex]?.logEntry?.type)).toEqual(["dev:buy", "dev:buy", "dev:buy"]);
  });

  it("keeps decisive awards and earlier moments in chronological replay order", async () => {
    const { stats, timeline } = await derive(playedArchive());
    expect(stats.keyMoments.map(({ kind }) => kind)).toEqual(["firstCity", "longestRoad", "monopoly", "longestRoad", "largestArmy", "longestRoad", "winningBuild"]);
    expect(stats.keyMoments[2]).toMatchObject({ turn: 2, amount: 5, resource: "Wood" });
    expect(stats.keyMoments[6]).toMatchObject({ turn: 3, pieceType: "city" });
    expect(stats.decisiveMoment).toMatchObject({ kind: "longestRoad", playerId: "0", turn: 3, regained: true });
    const eventIndexes = stats.keyMoments.map(({ eventIndex }) => eventIndex);
    expect(eventIndexes).toEqual([...eventIndexes].sort((a, b) => a - b));
    expect(eventIndexes.map((index) => timeline.events[index]?.logEntry?.type)).toEqual([
      "build:city", "award:longestRoad", "dev:monopolyResult", "award:longestRoad", "award:largestArmy", "award:longestRoad", "build:city",
    ]);
    for (const { turn, eventIndex } of stats.keyMoments) {
      const event = timeline.events[eventIndex];
      expect(event.displayTurn).toBe(turn);
      expect(buildReplayGameScreenProps({ event }).replayTurn).toBe(turn);
    }
    expect(timeline.turnStarts.some(({ turn }) => turn === 4)).toBe(true);
  });

  it("derives the same seekable moments and recovered purchases without a supplied timeline", async () => {
    const frames = playedArchive();
    const { deriveMatchStats } = await import("../deriveMatchStats.js");
    const { stats } = await derive(frames);
    expect(stats.keyMoments.length).toBeGreaterThan(0);
    expect(deriveMatchStats({ match, participants, frames })).toEqual(stats);
  });

  it.each([
    { label: "an empty bank", buildings: { 1: city("0") }, alternate: [], bank: [], remaining: [], blocked: [0, 0] },
    { label: "a partial allocation to one claimant", buildings: { 1: city("0") }, alternate: [], bank: ["Wood"], remaining: ["Wood"], blocked: [1, 0] },
    { label: "multiple claimants when unblocking would create a shortage", buildings: { 1: settlement("0"), 3: settlement("1") }, alternate: [3], bank: ["Wood"], remaining: [], blocked: [0, 0] },
    { label: "a single claimant already getting what the bank can pay", buildings: { 1: city("0"), 3: settlement("0") }, alternate: [3], bank: ["Wood"], remaining: [], blocked: [0, 0] },
    { label: "a roll that depleted the pre-roll bank", buildings: { 1: settlement("0"), 3: settlement("1") }, alternate: [3], bank: ["Wood", "Wood"], remaining: ["Wood"], blocked: [1, 0] },
  ])("accounts for $label when attributing blocked production", async ({ buildings, alternate, bank, remaining, blocked }) => {
    const { frames, act } = makeArchive();
    act({ turn: 1, change: (core) => {
      core.buildingsByNodeId = buildings;
      core.ruleset.bank.finite = true;
      core.bank.resources = bank;
    } });
    frames[0].state.G.tiles.push(land(44, 8, alternate));
    act({ turn: 1, rows: [row("roll", "0", { total: 8 })], change: (core) => { core.bank.resources = remaining; } });
    const before = structuredClone(frames);
    const { stats } = await derive(frames);
    expect(stats.players.map(({ blockedByRobber }) => blockedByRobber)).toEqual(blocked);
    expect(frames).toEqual(before);
  });

  it("reports no robber triggers in a game with no sevens and no winning build for a resignation", async () => {
    const { frames, act } = makeArchive();
    act({ turn: 1 });
    act({ turn: 1, rows: [row("roll", "0", { total: 4 })] });
    act({ turn: 1, rows: [row("game:over", "0", { reason: "Resignation", winnerId: "0" })], change: (core) => { core.gameOver = { winnerId: "0", reason: "Resignation" }; } });
    const { stats } = await derive(frames, { archiveMatch: {} });
    expect(stats).toMatchObject({ turns: 1, durationMs: null, winnerId: "0", finishReason: "Resignation", decisiveMoment: null, keyMoments: [] });
    expect(stats.players.every(({ sevensRolled, robbedOnSeven, robbedByKnight, blockedByRobber }) =>
      sevensRolled === 0 && robbedOnSeven === 0 && robbedByKnight === 0 && blockedByRobber === 0)).toBe(true);
  });

  it("counts the first normal turn as T1 in a native replay that includes lobby and placement", async () => {
    const { initialState, log, expected } = placementReplay;
    const roll = {
      _stateID: expected.stateID,
      action: { type: "MAKE_MOVE", payload: { type: "rollDice", playerID: expected.ctx.currentPlayer, args: [] } },
    };
    const frames = buildReplayFrames({ initialState, log: [...log, roll] });
    const { stats, timeline } = await derive(frames, { archiveMatch: {} });
    const rollEvent = timeline.events.find(({ logEntry }) => logEntry?.type === "roll");
    expect(stats.turns).toBe(1);
    expect(rollEvent.turn).toBeGreaterThan(1);
    expect(rollEvent.displayTurn).toBe(1);
    expect(timeline.events[0].displayTurn).toBe(0);
  });

  it("keeps the first city and winning VP draw when there are more than eight moments", async () => {
    const { frames, act } = makeArchive();
    act({ turn: 1 });
    act({ turn: 1, rows: [row("build:city", "1")], change: (core) => { core.buildingsByNodeId[2] = city("1"); } });
    for (let turn = 2; turn <= 14; turn += 1) {
      const player = String(turn % 2);
      act({ turn, rows: [row("award:longestRoad", player)], change: (core) => { core.awards.longestRoadOwnerId = player; } });
    }
    act({ turn: 15, rows: [row("dev:buy", "0", { cardType: "victoryPoint" }), row("game:over", "0", { reason: "victoryPoints", winnerId: "0" })], change: (core) => {
      core.playerStateById[0].devCards.push("victoryPoint");
      core.gameOver = { winnerId: "0", reason: "victoryPoints" };
    } });
    const { stats } = await derive(frames);
    expect(stats.keyMoments).toHaveLength(8);
    expect(stats.keyMoments[0]).toMatchObject({ kind: "firstCity", turn: 1 });
    expect(stats.keyMoments.at(-1)).toMatchObject({ kind: "winningPurchase", turn: 15 });
    expect(stats.decisiveMoment).toMatchObject({ kind: "longestRoad", turn: 14, playerId: "0" });
  });

  it("marks a missing card identity and missing robber state as unknown", async () => {
    const { frames, act } = makeArchive();
    act({ turn: 1, change: (core) => { delete core.robberTileId; } });
    act({ turn: 1, rows: [row("roll", "0", { total: 5 })] });
    act({ turn: 1, rows: [row("dev:buy", "0")] });
    const { stats } = await derive(frames);
    expect(stats.players[0].devCards).toMatchObject([{ turn: 1, cardType: null, held: null }]);
    expect(stats.players.map(({ blockedByRobber }) => blockedByRobber)).toEqual([null, null]);
  });

  it("does not infer blocked production if the first frame is already after the roll", async () => {
    const { frames, act } = makeArchive();
    act({ turn: 1, rows: [row("roll", "0", { total: 8 })] });
    const { stats } = await derive(frames);
    expect(stats.players.map(({ blockedByRobber }) => blockedByRobber)).toEqual([null, null]);
  });

  it("agrees across reconstructed notation and native-shaped replay frames", async () => {
    const record = JSON.parse(readFileSync("docs/notation/examples/settlehex-complete.han.json", "utf8"));
    const { frames, replay } = buildNotationReplayFile({ ...record, coverage: "prefix", result: null, actions: record.actions.slice(0, 140) });
    const seats = replay.participants;
    const nativeFrames = frames.map(({ annotation, ...frame }) => ({
      ...frame,
      state: { ...frame.state, ctx: { ...frame.state.ctx, turn: frame.state.ctx.turn + 6 }, G: { ...frame.state.G,
        gameLog: frame.state.G.gameLog.map(({ actionIndex, ...entry }) => ({ ...entry, turn: entry.turn + 6 })),
      } },
    }));
    const notation = await derive(frames, { archiveMatch: {}, seats });
    const native = await derive(nativeFrames, { archiveMatch: {}, seats });
    const withoutCursors = ({ decisiveMoment, keyMoments, players, ...stats }) => ({
      ...stats,
      keyMoments: keyMoments.map(({ eventIndex, ...moment }) => moment),
      players: players.map(({ devCards, ...player }) => ({ ...player, devCards: devCards.map(({ eventIndex, ...card }) => card) })),
    });
    expect(notation.stats.turns).toBeGreaterThan(1);
    expect(notation.stats.dice.some(({ count }) => count > 0)).toBe(true);
    expect(withoutCursors(native.stats)).toEqual(withoutCursors(notation.stats));
    for (const { timeline } of [notation, native]) {
      const firstRoll = timeline.events.find(({ logEntry }) => logEntry?.type === "roll");
      expect(firstRoll.displayTurn).toBe(1);
    }
  });
});
