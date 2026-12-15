import React, { useMemo } from "react";
import { Client } from "boardgame.io/react";
import { expect, userEvent, within } from "@storybook/test";
import { GameScreenWithEffects } from "../GameScreen";
import { ReplayPageClient } from "../../replay/ReplayPageClient";
import { MatchAlertContext } from "../../matches/alerts/MatchAlertProvider";
import { createSandboxGame } from "../../dev/sandbox/createSandboxGame";
import { buildSandboxMatchMetadata, cloneSandboxPreset } from "../../dev/sandbox/presets";

const preset = cloneSandboxPreset("trade-ready");
const matchMetadata = buildSandboxMatchMetadata(preset);
const conversation = [
  { id: "visitor-1", sender: "1", payload: "Good luck!" },
  { id: "self", sender: "0", payload: "You too" },
  { id: "visitor-2", sender: "1", payload: "Anyone have ore?" },
];
function NeutralBoard(props) {
  return <GameScreenWithEffects {...props} matchID="dev-sandbox"
    chatMessages={props.exampleChat ?? props.chatMessages}
    isConnected isMultiplayer={false} timerSnapshot={null}
    disconnectPresence={null} idlePresence={null}
    matchData={matchMetadata} matchMetadata={matchMetadata} />;
}
const NeutralSandbox = Client({
  game: createSandboxGame(preset), numPlayers: preset.numPlayers,
  board: NeutralBoard, debug: false,
});

const meta = {
  title: "Composed Surfaces/Gameplay/Feed Availability",
  parameters: { layout: "fullscreen" },
  decorators: [(Story) => <MatchAlertContext.Provider value={{}}><Story /></MatchAlertContext.Provider>],
};
export default meta;

export const PlayerChat = {
  render: () => <NeutralSandbox playerID="0" exampleChat={conversation} />,
  play: async ({ canvasElement }) => {
    const page = within(canvasElement.ownerDocument.body);
    const own = await page.findByRole("button", { name: "Player options for Visitor 1" });
    const seat = within(canvasElement.querySelector("#p1-opponent-box"));
    const opponent = seat.getByRole("button", { name: /^Player options for Visitor 2/ });

    // Check the actual hit area. A transparent overlay can intercept clicks
    // even when the name and stats aren't descendants of the trigger.
    const target = opponent.getBoundingClientRect();
    const name = seat.getByTitle("Visitor 2").getBoundingClientRect();
    expect(target.top).toBeGreaterThan(name.top + name.height / 2);
    expect(target.right).toBeLessThanOrEqual(seat.getByAltText("Longest road").getBoundingClientRect().left);

    await userEvent.click(own);
    await expect(await page.findByRole("link", { name: /View profile for Visitor 1/ })).toHaveAttribute("href", "/u/Visitor%201");
    expect(page.queryByRole("button", { name: /mute player/i })).not.toBeInTheDocument();
    await userEvent.click(opponent);
    await expect(await page.findByRole("link", { name: /View profile for Visitor 2/ })).toHaveAttribute("href", "/u/Visitor%202");
    await expect(await page.findByRole("button", { name: /mute player/i })).toBeEnabled();
    await userEvent.keyboard("{Escape}");
    canvasElement.dataset.avatarAssertions = "passed";
  },
};

// Real sandbox rules/state and screen, with a neutral viewer the interactive
// sandbox's seat selector cannot select. No separate command or feed model.
export const NeutralLive = {
  parameters: { viewport: { defaultViewport: "settlehexMobile" } },
  render: () => <NeutralSandbox playerID={null} />,
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement.ownerDocument.body);
    if (canvasElement.ownerDocument.defaultView.innerWidth < 640) {
      const log = await screen.findByRole("button", { name: "Open game log", exact: true });
      log.focus();
      await userEvent.keyboard("{Enter}");
      await expect(await screen.findByRole("tab", { name: "Game Log", exact: true })).toBeVisible();
      await userEvent.click(screen.getByRole("tab", { name: "Chat", exact: true }));
    } else {
      await expect(await screen.findByRole("region", { name: "Game feed", exact: true })).toBeVisible();
    }
    await expect(screen.queryByRole("textbox", { name: "Chat message" })).not.toBeInTheDocument();
    await expect(screen.queryByRole("button", { name: "Roll dice", exact: true })).not.toBeInTheDocument();
    await expect(screen.queryByRole("button", { name: "Hold to end turn", exact: true })).not.toBeInTheDocument();
    canvasElement.dataset.feedAssertions = "passed";
  },
};

const duelMetadata = buildSandboxMatchMetadata({ playerIds: ["0", "1"] });
const duelReplay = {
  match: { replayId: "sandbox-duel", bgioMatchId: "sandbox-duel", playerCount: 2, winnerSeatId: null },
  participants: duelMetadata.map(player => ({
    seatId: player.id, usernameSnapshot: player.name,
    avatarColorSnapshot: player.data.color, avatarEmojiSnapshot: player.data.emoji,
  })),
  chatMessages: [], isComplete: false,
};
function NeutralReplayBoard({ G, ctx }) {
  const frames = useMemo(() => [{
    index: 0, annotation: { label: "Initial setup", notes: [] }, state: { G, ctx },
  }], [G, ctx]);
  return <ReplayPageClient replay={duelReplay} frames={frames} />;
}
const DuelSandbox = Client({
  game: createSandboxGame({}), numPlayers: 2, board: NeutralReplayBoard, debug: false,
});

export const NeutralDuelReplay = {
  parameters: { viewport: { defaultViewport: "settlehexMobile" } },
  render: () => <DuelSandbox playerID={null} />,
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement.ownerDocument.body);
    const log = await screen.findByRole("button", { name: "Open game log", exact: true });
    log.focus();
    await userEvent.keyboard("{Enter}");
    await expect(await screen.findByRole("tab", { name: "Game Log", exact: true })).toBeVisible();
    await userEvent.click(screen.getByRole("tab", { name: "Chat", exact: true }));
    await expect(screen.queryByRole("textbox", { name: "Chat message" })).not.toBeInTheDocument();
    canvasElement.dataset.feedAssertions = "passed";
  },
};
