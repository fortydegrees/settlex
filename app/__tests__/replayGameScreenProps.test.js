import { expect, it } from "vitest";
import { buildReplayGameScreenProps, getReplayTranscript } from "../_features/replay/replayGameScreenProps";
import { buildReplayTimeline } from "../_features/replay/replayTimeline";

it("steps between logged moves across decision and observation frames without losing exact seeks", () => {
  const road = { id: "road", type: "build:road", actorId: "1", data: {} };
  const settlement = { id: "house", type: "build:settlement", actorId: "1", data: {} };
  const divider = { id: "divider", type: "turn:end", actorId: "1", data: {} };
  const roll = { id: "roll", type: "roll", actorId: "0", data: { dice: [1, 2] } };
  const gain = { id: "gain", type: "resource:gain", actorId: "1", data: { resources: { Ore: 1 } } };
  const frames = Array.from({ length: 17 }, (_, index) => ({
    index,
    annotation: { label: index === 2 ? "Decision" : "Observed state update" },
    state: {
      G: { gameLog: [road, settlement, divider, roll, gain].filter((_, i) => index >= [1, 14, 15, 16, 16][i]) },
      ctx: { turn: index < 15 ? 36 : 37 },
    },
  }));
  const timeline = buildReplayTimeline({ frames, logOnly: true });
  expect(timeline.events.map(e => e.frameIndex)).toEqual([0, 1, 14, 16]);
  expect(timeline.events.map(e => e.logEntry?.type)).toEqual([undefined, "build:road", "build:settlement", "roll"]);
  expect(timeline.logEventIndexByKey).toEqual({ road: 1, house: 2, divider: 3, roll: 3, gain: 3 });
  expect(timeline.events[3].logEntryKey).toBe("gain");
  expect(timeline.turnStarts.at(-1)).toEqual({ turn: 37, eventIndex: 3 });
  expect(timeline.scoreSeries.map(point => point.eventIndex)).toEqual([0, 1, 2, 3]);
  expect(buildReplayTimeline({ frames }).events).toHaveLength(frames.length);

  const final = frames.at(-1);
  frames.push({ ...final, index: 17 });
  expect(buildReplayTimeline({ frames, logOnly: true }).events.at(-1).frameIndex).toBe(16);
  frames.push({ ...final, index: 18, state: { ...final.state, ctx: { turn: 37, gameover: { winnerId: "1" } } } });
  expect(buildReplayTimeline({ frames, logOnly: true }).events.at(-1).frameIndex).toBe(18);
});

it("numbers an imported log from the same first normal turn without re-keying the moves", () => {
  const build = { id: "a", type: "build:settlement", actorId: "0", data: {} };
  const roll = { id: "b", type: "roll", actorId: "0", data: { dice: [3, 2] } };
  const frames = [[build], [build, roll]].map((gameLog, index) => ({
    index, annotation: { label: "Position" },
    state: { G: { gameLog, core: {} }, ctx: { phase: index ? "normal" : "placement", turn: index ? 5 : 4 } },
  }));
  const timeline = buildReplayTimeline({ frames, getVictoryPointsForState: () => 0 });
  const transcript = getReplayTranscript(timeline);
  expect(transcript).toMatchObject([{ id: "a", phase: "placement", turn: 4 }, { id: "b", phase: "main", turn: 5 }]);
  expect(timeline.events[timeline.logEventIndexByKey[transcript[1].id]].displayTurn).toBe(1);
  expect(roll.phase).toBeUndefined();
});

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
