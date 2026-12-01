import { useState } from "react";
import { expect, fn, userEvent, within } from "@storybook/test";
import { GameOverModal } from "./GameOverModal";
import { MatchResultPill } from "./MatchResultPill";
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
  onStats,
}) {
  const [open, setOpen] = useState(!closed);
  const result = getMatchResult({ scoreboard, reason, viewerId, metadata, emojiMap });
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
        onViewSummary={onStats}
        onLobby={fn()}
        collapseToPill={!open}
      />
      {!open && <MatchResultPill result={result} onShow={() => setOpen(true)} onStats={onStats} />}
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
export const Keyboard = {
  play: async ({ canvasElement, args }) => {
    const screen = within(canvasElement.ownerDocument.body);
    await expect(await screen.findByRole("button", { name: "Match stats" })).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    await userEvent.click(await screen.findByRole("button", { name: "Show result" }));
    await userEvent.click(await screen.findByRole("button", { name: "Match stats" }));
    expect(args.onStats).toHaveBeenCalled();
  },
};
