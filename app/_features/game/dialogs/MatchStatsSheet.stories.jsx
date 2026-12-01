import { expect, fn, userEvent, waitFor, within } from "@storybook/test";
import { MatchStatsSheet } from "./MatchStatsSheet";

const scoreSeries = (turns, changes) => Array.from({ length: turns }, (_, index) => {
  const turn = index + 1;
  return {
    turn,
    points: changes.findLast(([changeTurn]) => changeTurn <= turn)?.[1] ?? 0,
  };
});

const lastTurn = 33;
const duelPlayers = [
  {
    id: "0",
    name: "MerryWheatXC",
    color: "white",
    score: 15,
    points: { settlements: 3, cities: 8, longestRoad: 2, largestArmy: 0, victoryCards: 2 },
    pointsByTurn: scoreSeries(lastTurn, [
      [1, 2], [3, 3], [7, 4], [11, 5], [13, 6], [15, 7], [17, 8], [19, 9],
      [21, 10], [23, 13], [25, 14], [28, 12], [29, 14], [33, 15],
    ]),
    sevensRolled: 4,
    robbedOnSeven: 2,
    robbedByKnight: 4,
    discarded: 5,
    blockedByRobber: 7,
    fromDice: { Wood: 21, Brick: 18, Sheep: 14, Wheat: 17, Ore: 15 },
    fromDiceTotal: 85,
    devCards: [
      { turn: 15, cardType: "knight", held: false },
      { turn: 17, cardType: "victoryPoint", held: true },
      { turn: 21, cardType: "yearOfPlenty", held: false },
      { turn: 25, cardType: "victoryPoint", held: true },
      { turn: 27, cardType: "roadBuilding", held: false },
      { turn: 31, cardType: "knight", held: true },
    ],
  },
  {
    id: "1",
    name: "SettleGraph G23",
    color: "royal",
    score: 12,
    points: { settlements: 3, cities: 6, longestRoad: 0, largestArmy: 2, victoryCards: 1 },
    pointsByTurn: scoreSeries(lastTurn, [
      [1, 2], [4, 3], [8, 4], [10, 6], [14, 7], [16, 8], [20, 9], [24, 10],
      [26, 11], [28, 13], [29, 11], [32, 12],
    ]),
    sevensRolled: 2,
    robbedOnSeven: 4,
    robbedByKnight: 1,
    discarded: 0,
    blockedByRobber: 4,
    fromDice: { Wood: 18, Brick: 22, Sheep: 12, Wheat: 15, Ore: 16 },
    fromDiceTotal: 83,
    devCards: [
      { turn: 2, cardType: "knight", held: false },
      { turn: 4, cardType: "knight", held: false },
      { turn: 6, cardType: "knight", held: false },
      { turn: 16, cardType: "monopoly", held: false },
      { turn: 24, cardType: "victoryPoint", held: true },
      { turn: 28, cardType: "knight", held: false },
    ],
  },
];

const moment = (turn, eventIndex, kind, playerId, description, extra) => ({
  turn, eventIndex, kind, playerId, description,
  title: `${duelPlayers.find((player) => player.id === playerId).name} ${description}`,
  ...extra,
});
const keyMoments = [
  moment(10, 61, "largestArmy", "1", "took Largest Army with a third knight"),
  moment(13, 82, "firstCity", "0", "built a first city on wheat 10", { pieceType: "city" }),
  moment(18, 113, "monopoly", "1", "played Monopoly for 4 wheat"),
  moment(23, 147, "longestRoad", "0", "took Longest Road at 6 roads"),
  moment(28, 186, "longestRoad", "1", "took Longest Road with a seventh road"),
  moment(29, 192, "longestRoad", "0", "played Road Building and took back Longest Road", { cardType: "roadBuilding" }),
  moment(33, 218, "winningBuild", "0", "built a city on ore 8 to reach 15", { pieceType: "city" }),
];
const rollCounts = [1, 2, 3, 4, 4, 6, 5, 4, 2, 1, 1];
const makeDice = (counts) => {
  const totalRolls = counts.reduce((sum, count) => sum + count, 0);
  return counts.map((count, index) => ({
    total: index + 2,
    count,
    expected: ((6 - Math.abs(index - 5)) / 36) * totalRolls,
  }));
};
const duelStats = {
  mode: "duel",
  winnerId: "0",
  finishReason: "victoryPoints",
  endedAt: "2026-12-01T18:00:00Z",
  turns: lastTurn,
  durationMs: 1_450_000,
  players: duelPlayers,
  dice: makeDice(rollCounts),
  keyMoments,
  decisiveMoment: {
    ...keyMoments[5],
    description: "Longest Road taken back for good",
  },
};

const fourSeatKeyMoments = [
  moment(13, 82, "firstCity", "0", "built a first city on wheat 10", { pieceType: "city" }),
  moment(22, 142, "largestArmy", "1", "took Largest Army with a third knight"),
  moment(25, 161, "longestRoad", "0", "took Longest Road at 6 roads"),
  moment(30, 198, "monopoly", "1", "played Monopoly for 4 wheat"),
  moment(33, 218, "winningBuild", "0", "built a city on ore 8 to reach 10", { pieceType: "city" }),
];
const fourSeatStats = {
  ...duelStats,
  mode: "standard-4p",
  keyMoments: fourSeatKeyMoments,
  decisiveMoment: { ...fourSeatKeyMoments[2], description: "Longest Road taken for good" },
  players: [
    {
      ...duelPlayers[0],
      score: 10,
      points: { settlements: 2, cities: 6, longestRoad: 2, largestArmy: 0, victoryCards: 0 },
      pointsByTurn: scoreSeries(lastTurn, [[1, 2], [5, 3], [9, 4], [13, 5], [17, 6], [21, 7], [25, 9], [33, 10]]),
      sevensRolled: 2,
      robbedOnSeven: 1,
      robbedByKnight: 1,
      discarded: 4,
      fromDice: { Wood: 13, Brick: 12, Sheep: 8, Wheat: 13, Ore: 11 },
      fromDiceTotal: 57,
      devCards: [
        { turn: 17, cardType: "knight", held: false },
        { turn: 21, cardType: "roadBuilding", held: false },
        { turn: 25, cardType: "yearOfPlenty", held: false },
        { turn: 29, cardType: "knight", held: true },
      ],
    },
    {
      ...duelPlayers[1],
      score: 7,
      points: { settlements: 3, cities: 2, longestRoad: 0, largestArmy: 2, victoryCards: 0 },
      pointsByTurn: scoreSeries(lastTurn, [[1, 2], [6, 3], [10, 4], [22, 6], [26, 7]]),
      robbedOnSeven: 2,
      robbedByKnight: 2,
      fromDice: { Wood: 10, Brick: 12, Sheep: 8, Wheat: 7, Ore: 8 },
      fromDiceTotal: 45,
      devCards: [
        { turn: 2, cardType: "knight", held: false },
        { turn: 6, cardType: "knight", held: false },
        { turn: 10, cardType: "knight", held: false },
        { turn: 26, cardType: "monopoly", held: false },
      ],
    },
    {
      id: "2",
      name: "TheLongestHarbourTraderName",
      color: "orange",
      score: 5,
      points: { settlements: 3, cities: 0, longestRoad: 0, largestArmy: 0, victoryCards: 2 },
      pointsByTurn: scoreSeries(lastTurn, [[1, 2], [11, 3], [19, 4], [31, 5]]),
      sevensRolled: 1,
      robbedOnSeven: 2,
      robbedByKnight: 1,
      discarded: 0,
      blockedByRobber: 2,
      fromDice: { Wood: 4, Brick: 3, Sheep: 4, Wheat: 5, Ore: 6 },
      fromDiceTotal: 22,
      devCards: [
        { turn: 19, cardType: "victoryPoint", held: true },
        { turn: 23, cardType: "knight", held: false },
        { turn: 31, cardType: "victoryPoint", held: true },
      ],
    },
    {
      id: "3",
      name: "Docksettler",
      color: "green",
      score: 4,
      points: { settlements: 2, cities: 2, longestRoad: 0, largestArmy: 0, victoryCards: 0 },
      pointsByTurn: scoreSeries(lastTurn, [[1, 2], [12, 3], [20, 4]]),
      sevensRolled: 1,
      robbedOnSeven: 1,
      robbedByKnight: 1,
      discarded: 0,
      blockedByRobber: 1,
      fromDice: { Wood: 3, Brick: 1, Sheep: 3, Wheat: 4, Ore: 3 },
      fromDiceTotal: 14,
      devCards: [],
    },
  ],
};

const meta = {
  title: "Composed Surfaces/Postgame & Replay/Match Stats",
  component: MatchStatsSheet,
  args: {
    open: true,
    status: "ready",
    stats: duelStats,
    onWatchMoment: fn(),
    onClose: fn(),
    onRetry: fn(),
  },
};

export default meta;

export const FirstScreen = {
  play: async ({ canvasElement, args }) => {
    const screen = within(canvasElement.ownerDocument.body);
    const dialog = await screen.findByRole("dialog", { name: "Match stats" });
    const sheet = within(dialog);
    expect(sheet.getByRole("heading", { name: "MerryWheatXC wins 15–12" })).toBeVisible();
    const overview = within(sheet.getByLabelText("Match overview"));
    expect(overview.getByText("MerryWheatXC")).toBeVisible();
    expect(overview.getByText("SettleGraph G23")).toBeVisible();

    args.onWatchMoment.mockClear();
    await userEvent.click(overview.getByRole("button", { name: /Watch decisive moment, turn 29/ }));
    expect(args.onWatchMoment).toHaveBeenCalledOnce();
    expect(args.onWatchMoment).toHaveBeenCalledWith(192);
  },
};

export const FullScroll = {
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement.ownerDocument.body);
    const production = await screen.findByRole("region", { name: "From dice" });
    await waitFor(() => {
      for (const resource of ["Wood", "Brick", "Sheep", "Wheat", "Ore"]) {
        expect(within(production).getByRole("img", { name: resource }).naturalWidth).toBeGreaterThan(0);
      }
    });
  },
  parameters: {
    viewport: {
      defaultViewport: "matchStatsFull",
      viewports: {
        matchStatsFull: {
          name: "Match stats full scroll (1600 × 1460)",
          styles: { width: "1600px", height: "1460px" },
        },
      },
    },
  },
};

export const KeyMomentNavigation = {
  play: async ({ canvasElement, args }) => {
    const screen = within(canvasElement.ownerDocument.body);
    const dialog = await screen.findByRole("dialog", { name: "Match stats" });
    const sheet = within(dialog);
    const watch = sheet.getByRole("button", { name: /played Monopoly for 4 wheat/ });
    args.onWatchMoment.mockClear();
    watch.focus();
    await userEvent.keyboard("{Enter}");
    expect(args.onWatchMoment).toHaveBeenCalledOnce();
    expect(args.onWatchMoment).toHaveBeenCalledWith(113);
    expect(sheet.getByRole("heading", { name: "MerryWheatXC wins 15–12" })).toBeVisible();
  },
};

export const FourSeats = {
  args: { stats: fourSeatStats },
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement.ownerDocument.body);
    expect(await screen.findByRole("heading", { name: "MerryWheatXC wins 10–7–5–4" })).toBeVisible();
  },
};

export const Resignation = {
  args: {
    stats: {
      ...duelStats,
      turns: lastTurn - 1,
      finishReason: "Resignation",
      dice: makeDice(rollCounts.map((count, index) => index === 4 ? count - 1 : count)),
      keyMoments: keyMoments.slice(0, -1),
      decisiveMoment: null,
      players: [
        {
          ...duelPlayers[0],
          score: 14,
          points: { ...duelPlayers[0].points, settlements: 4, cities: 6 },
          pointsByTurn: duelPlayers[0].pointsByTurn.slice(0, -1),
        },
        { ...duelPlayers[1], pointsByTurn: duelPlayers[1].pointsByTurn.slice(0, -1) },
      ],
    },
  },
};

export const Loading = { args: { status: "loading", stats: null } };

export const Retry = {
  args: { status: "error", stats: null },
  play: async ({ canvasElement, args }) => {
    const screen = within(canvasElement.ownerDocument.body);
    const dialog = await screen.findByRole("dialog", { name: "Match stats" });
    const sheet = within(dialog);
    expect(sheet.getByRole("alert")).toHaveTextContent("Match stats couldn’t be loaded.");
    args.onRetry.mockClear();
    args.onClose.mockClear();
    await userEvent.click(sheet.getByRole("button", { name: "Retry" }));
    expect(args.onRetry).toHaveBeenCalledOnce();
    await userEvent.keyboard("{Escape}");
    expect(args.onClose).toHaveBeenCalledOnce();
  },
};
