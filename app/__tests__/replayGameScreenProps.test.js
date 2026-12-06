import { expect, it } from "vitest";
import { buildReplayGameScreenProps } from "../_features/replay/replayGameScreenProps";
import { buildReplayTimeline } from "../_features/replay/replayTimeline";

it.each([false, true])(
  "keeps the full transcript navigable while showing the selected board position (annotated %s)",
  (annotated) => {
    const roll = { id: "roll", type: "roll", actorId: "1", data: { dice: [2, 3] } };
    const steal = {
      id: "steal", type: "robber:steal", actorId: "2",
      data: { victimId: "1", resource: "Ore" },
    };
    const frames = [[], [roll], [roll, steal]].map((gameLog, index) => ({
      index,
      state: { G: { gameLog, core: {} }, ctx: { turn: index + 1 } },
      ...(annotated ? { annotation: { label: "Position", notes: [] } } : {}),
    }));
    const timeline = buildReplayTimeline({ frames, getVictoryPointsForState: () => 0 });
    const first = timeline.events[0];
    const fullLog = timeline.events.at(-1).visibleLogEntries;
    const props = buildReplayGameScreenProps({
      event: first, logEntries: fullLog, perspectiveId: "1",
    });
    expect(props.replayLogEntries.map((entry) => entry.id)).toEqual(["roll", "steal"]);
    expect(props.G).toBe(first.state.G);
    expect(props.replayTurn).toBe(1);
    expect(props.replayActiveLogEntryKey).toBe(first.logEntryKey);
    const target = timeline.events[timeline.logEventIndexByKey.steal];
    expect(target.state.ctx.turn).toBe(3);
    const hidden = buildReplayGameScreenProps({
      event: first, logEntries: fullLog, perspectiveId: null, revealAllHands: false,
    });
    expect(hidden.replayLogEntries.map((entry) => entry.id)).toEqual(["roll", "steal"]);
    expect(hidden.replayLogEntries[1].data.resource).toBeUndefined();
    const selected = buildReplayGameScreenProps({
      event: target, logEntries: fullLog, perspectiveId: "1",
    });
    expect(selected.G).toBe(target.state.G);
    expect(selected.replayActiveLogEntryKey).toBe("steal");
    expect(selected.replayLogEntries).toEqual(props.replayLogEntries);
    expect(fullLog[1].data.resource).toBe("Ore");
  }
);

it.each([false, true])("hides future speech in the full navigation transcript (reveal %s)", (revealAllHands) => {
  const roll = { id: "roll", type: "roll", actorId: "1", data: { dice: [2, 3] } };
  const remark = { id: "first-remark", type: "table:talk", actorId: "1", data: { text: "Close one." } };
  const road = { id: "road", type: "build:road", actorId: "1", data: {} };
  const later = { id: "later-remark", type: "table:talk", actorId: "1", data: { text: "Your turn." } };
  const fullLog = [roll, remark, road, later];
  const readLog = visibleLogEntries => buildReplayGameScreenProps({
    event: { state: {}, visibleLogEntries }, logEntries: fullLog, revealAllHands,
  }).replayLogEntries;
  expect(readLog([])).toEqual([roll, road]);
  expect(readLog([roll, remark])).toEqual([roll, remark, road]);
  expect(readLog(fullLog)).toEqual(fullLog);
});

it("projects the selected historical frame and player perspective", () => {
  const state = {
    G: {
      core: {
        playerStateById: {
          "1": { resources: ["Wood"], devCards: ["Knight"] },
        },
      },
    },
    ctx: { currentPlayer: "1" },
    plugins: {},
  };
  const props = buildReplayGameScreenProps({
    event: { state, turn: 7, visibleLogEntries: [], logEntryKey: null },
    perspectiveId: "1",
    matchID: "m1",
    matchData: [],
    resultsOpen: false,
  });
  expect(props.G).toBe(state.G);
  expect(props.playerID).toBe("1");
  expect(props.G.core.playerStateById["1"].devCards).toEqual(["Knight"]);
  expect(props.isReplay).toBe(true);
  expect(props.replayTurn).toBe(7);
  expect(props.moves.rollDice()).toBeUndefined();
});

it.each([["0", "Ore"], ["1", "Ore"], ["2", undefined], [null, undefined]])(
  "projects stolen-resource log details for replay perspective %s",
  (perspectiveId, resource) => {
    const entries = [{ id: 1, type: "robber:steal", actorId: "0",
      data: { victimId: "1", resource: "Ore" } }];
    const props = buildReplayGameScreenProps({
      event: { state: {}, visibleLogEntries: entries }, perspectiveId, revealAllHands: false
    });
    expect(props.replayLogEntries[0].data.resource).toBe(resource);
    expect(entries[0].data.resource).toBe("Ore");
  }
);

it("suppresses result entry for a partial capture while keeping archived defaults", () => {
  expect(buildReplayGameScreenProps({event:{state:{}},isComplete:false}).replayCanShowResults).toBe(false);
  expect(buildReplayGameScreenProps({event:{state:{}}}).replayCanShowResults).toBe(true);
});

// A partial capture still exposes all recorded entries; it must not invent a result.
it("keeps a partial capture's transcript browsable without exposing results", () => {
  const entries = [{ id: "later", type: "roll", actorId: "0" }];
  const props = buildReplayGameScreenProps({
    event: { state: {}, visibleLogEntries: [] }, logEntries: entries, isComplete: false,
  });
  expect(props.replayLogEntries).toEqual(entries);
  expect(props.replayCanShowResults).toBe(false);
});

it("keeps the native seek targets of legacy rows without IDs when future speech is hidden", () => {
  const roll = { type: "roll", actorId: "0", turn: 1, data: { dice: [2, 3] } };
  const gain = { type: "resource:gain", actorId: "1", turn: 1, data: { resources: { Ore: 1 } } };
  const talk = { type: "table:talk", actorId: "0", turn: 1, data: { text: "Nice." } };
  const road = { type: "build:road", actorId: "0", turn: 1 };
  const frames = [[], [roll, gain], [roll, gain, talk], [roll, gain, talk, road]]
    .map((gameLog, index) => ({ index, state: { G: { gameLog }, ctx: { turn: 1, phase: "main" } } }));
  const timeline = buildReplayTimeline({ frames });
  const logEntries = timeline.events.at(-1).visibleLogEntries;
  const props = buildReplayGameScreenProps({ event: timeline.events[0], logEntries });
  const [rollRow, gainRow, roadRow] = props.replayLogEntries;
  expect(props.replayLogEntries).toHaveLength(3);
  expect(timeline.logEventIndexByKey[rollRow.id]).toBe(1);
  expect(timeline.logEventIndexByKey[gainRow.id]).toBe(2);
  expect(timeline.events[timeline.logEventIndexByKey[roadRow.id]].logEntry).toBe(road);
  expect(road.id).toBeUndefined();
});
