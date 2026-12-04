import { useRef, useState } from "react";
import { expect, fn, userEvent, within } from "@storybook/test";
import { GameOverModal } from "./GameOverModal";
import { PostgameResultsButton } from "./PostgameResultsButton";
import { getMatchResult } from "../model/matchResult";
import { SETTLEHEX_TABLE_BACKGROUND } from "../../theme/backgrounds";

const seats = [
  {
    id: "0",
    name: "MerryWheatXC",
    color: "white",
    vp: 15,
    isWinner: true,
    points: { settlements: 3, cities: 6, longestRoad: 2, largestArmy: 2, victoryCards: 2 },
  },
  {
    id: "1",
    name: "SettleGraph G23",
    color: "royal",
    vp: 12,
    isWinner: false,
    points: { settlements: 4, cities: 8 },
  },
];
const metadata = [
  { id: "0", data: {} },
  { id: "1", data: { participantType: "bot" } },
];
const emojiMap = { 0: "🤑", 1: "🤖", 2: "🦊" };

function ResultExample({
  viewerId,
  scoreboard = seats,
  reason = "victoryPoints",
  closed = false,
  ratingResult,
  matchMetadata = metadata,
  avatarMap = emojiMap,
  onStats,
  isReplay = false,
}) {
  const [open, setOpen] = useState(!closed);
  const [view, setView] = useState("overview");
  const resultsButton = useRef(null);
  const statsButton = useRef(null);
  const opener = useRef(resultsButton);
  const show = (next, trigger) => {
    opener.current = trigger;
    setView(next);
    setOpen(true);
  };
  const result = getMatchResult({ scoreboard, reason, viewerId, metadata: matchMetadata, emojiMap: avatarMap, ratingResult });
  const winner = result.rows[0];
  return (
    <div style={{ background: SETTLEHEX_TABLE_BACKGROUND, minHeight: "100vh" }}>
      <GameOverModal
        open={open}
        title={viewerId === winner.id ? "You win!" : `${winner.name} wins!`}
        scoreboard={scoreboard}
        result={result}
        isWinner={viewerId === winner.id}
        onClose={() => setOpen(false)}
        view={view}
        isReplay={isReplay}
        finalFocus={() => opener.current.current}
        onViewSummary={() => { onStats(); setView("stats"); }}
        onShowOverview={() => setView("overview")}
        onLobby={fn()}
      />
      <PostgameResultsButton
        hidden={open}
        buttonRef={resultsButton}
        statsButtonRef={statsButton}
        onShow={() => show("overview", resultsButton)}
        onShowStats={() => show("stats", statsButton)}
      />
    </div>
  );
}

const meta = {
  title: "Composed Surfaces/Postgame & Replay/Result Card",
  parameters: { layout: "fullscreen" },
  args: { viewerId: "0", onStats: fn() },
  render: (args) => <ResultExample {...args} />,
};
export default meta;

export const Winner = {};
export const OpponentWon = {
  args: {
    scoreboard: [
      { ...seats[0], isWinner: false, vp: 12, points: seats[1].points },
      { ...seats[1], isWinner: true, vp: 15, points: seats[0].points },
    ],
  },
};
export const Spectator = { args: { viewerId: null } };
export const Resignation = {
  args: {
    reason: "Resignation",
    scoreboard: [
      { ...seats[0], vp: 5 },
      { ...seats[1], vp: 8 },
    ],
  },
};
export const ThreePlayers = {
  args: {
    scoreboard: [
      { ...seats[0], vp: 10, points: { settlements: 2, cities: 6, longestRoad: 2 } },
      { ...seats[1], vp: 7, points: { settlements: 3, cities: 2, largestArmy: 2 } },
      { id: "2", name: "HarbourFox", color: "green", vp: 6, points: { settlements: 2, cities: 4 } },
    ],
  },
};
export const Closed = { args: { closed: true } };
export const BackToReplay = {
  args: { isReplay: true },
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement.ownerDocument.body);
    const back = await screen.findByRole("button", { name: "Back to replay" });
    await expect(back).toHaveFocus();
    await userEvent.click(screen.getByRole("button", { name: "Stats", exact: true }));
    await expect(back).toBeVisible();
    await userEvent.click(back);
    await expect(await screen.findByRole("button", { name: "Open game results" })).toHaveFocus();
  },
};
export const Keyboard = {
  play: async ({ canvasElement, args }) => {
    const screen = within(canvasElement.ownerDocument.body);
    await expect(await screen.findByRole("button", { name: "Close result" })).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    const stats = await screen.findByRole("button", { name: "Open match stats" });
    await userEvent.click(stats);
    const sheet = within(await screen.findByRole("dialog", { name: "Match stats" }));
    await expect(sheet.getByText("Detailed stats are unavailable for this match.")).toBeVisible();
    await userEvent.click(sheet.getByRole("button", { name: "Overview" }));
    const overview = within(await screen.findByRole("dialog", { name: "You win!" }));
    await expect(overview.getByRole("button", { name: "Overview" })).toHaveFocus();
    await userEvent.click(overview.getByRole("button", { name: "Stats" }));
    expect(args.onStats).toHaveBeenCalled();
    await userEvent.keyboard("{Escape}");
    await expect(stats).toHaveFocus();
  },
};

const ratedScoreboard = [
  { id: "0", name: "MerryWheatXC", color: "sky", vp: 15, isWinner: true },
  { id: "1", name: "KnightShift", color: "magenta", vp: 11, isWinner: false },
];
const ratedArgs = {
  scoreboard: ratedScoreboard,
  matchMetadata: [],
  avatarMap: { 0: "🤑", 1: "🐴" },
};
const settledChanges = [
  { seatId: "0", change: 14, rating: "1612" },
  { seatId: "1", change: -11, rating: "1527" },
];

export const RatedWin = {
  args: { ...ratedArgs, ratingResult: { status: "rated", changes: settledChanges } },
};
export const RatedLoss = {
  args: {
    ...ratedArgs,
    scoreboard: [
      { ...ratedScoreboard[0], vp: 11, isWinner: false },
      { ...ratedScoreboard[1], vp: 15, isWinner: true },
    ],
    ratingResult: { status: "rated", changes: [
      { seatId: "0", change: -11, rating: "1601" },
      { seatId: "1", change: 11, rating: "1538" },
    ] },
  },
};
export const RatedProvisional = {
  args: {
    ...ratedArgs,
    scoreboard: ratedScoreboard.map((row, index) => ({ ...row, points: seats[index].points })),
    ratingResult: { status: "rated", changes: [
      { seatId: "0", change: 107, rating: "1607?", games: 1, provisional: true },
      { seatId: "1", change: -107, rating: "1393?", games: 1, provisional: true },
    ] },
  },
};
export const RatingSettled = {
  args: {
    ...ratedArgs,
    ratingResult: { status: "rated", changes: [
      { ...settledChanges[0], settled: true },
      settledChanges[1],
    ] },
  },
};
export const RatingUnchanged = {
  args: {
    ...ratedArgs,
    ratingResult: { status: "rated", changes: [{ ...settledChanges[0], change: 0 }, settledChanges[1]] },
  },
};
export const RatingPending = {
  args: { ...ratedArgs, ratingResult: { status: "pending" } },
};
export const PublicMatchAborted = {
  args: {
    ...ratedArgs,
    scoreboard: ratedScoreboard.map((row) => ({ ...row, vp: 0 })),
    reason: "Resignation",
    ratingResult: { status: "aborted" },
  },
};
export const RatedSpectator = { args: { ...RatedWin.args, viewerId: null } };
