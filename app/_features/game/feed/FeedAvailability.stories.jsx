import React, { useMemo, useState } from "react";
import { Client } from "boardgame.io/react";
import { expect, fireEvent, userEvent, waitFor, within } from "@storybook/test";
import { GameScreenWithEffects } from "../GameScreen";
import { ReplayPageClient } from "../../replay/ReplayPageClient";
import { MatchAlertContext } from "../../matches/alerts/MatchAlertProvider";
import { createSandboxGame } from "../../dev/sandbox/createSandboxGame";
import { buildSandboxMatchMetadata, cloneSandboxPreset } from "../../dev/sandbox/presets";
import { Button } from "../../../ui/Button";

const preset = cloneSandboxPreset("trade-ready");
const matchMetadata = buildSandboxMatchMetadata(preset);
const conversation = [
  { id: "visitor-1", sender: "1", payload: "Good luck!" },
  { id: "self", sender: "0", payload: "You too" },
  { id: "visitor-2", sender: "1", payload: "Anyone have ore?" },
];
function NeutralBoard(props) {
  const G = useMemo(() => props.exampleLog ? { ...props.G, gameLog: props.exampleLog } : props.G,
    [props.G, props.exampleLog]);
  return <GameScreenWithEffects {...props} matchID="dev-sandbox"
    G={G} sendChatMessage={props.exampleSend ?? props.sendChatMessage}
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

// Full table with enough past turns to scroll even at the largest log size.
// Keep the transport local so incoming chat can be tested while minimised.
const history = Array.from({ length: 20 }, (_, index) => {
  const turn = index + 1;
  const actorId = String(turn % 4);
  const entry = (type, data) => ({ id: `${turn}-${type}`, turn, actorId, type, data });
  return [
    entry("roll", { dice: [[2, 3], [4, 6], [3, 5], [1, 5]][index % 4] }),
    entry("resource:gain", { resources: [{ Wood: 1 }, { Sheep: 1 }, { Wheat: 2 }, { Ore: 2 }][index % 4] }),
    ...(turn % 4 === 3 ? [
      entry("trade:maritime", { give: { Wheat: 4 }, receive: { Ore: 1 } }),
      entry("dev:buy", {}),
    ] : []),
  ];
}).flat();

function TableFeedFixture() {
  const [messages, setMessages] = useState(conversation);
  const append = (sender, payload) => setMessages((rows) => [
    ...rows, { id: `table-${rows.length}`, sender, payload },
  ]);
  return <>
    <NeutralSandbox playerID="0" exampleLog={history} exampleChat={messages}
      exampleSend={(payload) => append("0", payload)} />
    <div className="fixed right-ui-4 top-1/3 z-40">
      <Button variant="utility" onClick={() => append("2", "I can trade ore for wheat.")}>Receive chat</Button>
    </div>
  </>;
}

export const DesktopMatchFeed = {
  parameters: { viewport: { defaultViewport: "settlehexDesktop" } },
  render: () => <TableFeedFixture />,
};

export const MobileFeedHistory = {
  parameters: { viewport: { defaultViewport: "settlehexMobile" } },
  render: () => <TableFeedFixture />,
  play: async ({ canvasElement }) => {
    const body = canvasElement.ownerDocument.body;
    const screen = within(body);
    await userEvent.click(await screen.findByRole("button", { name: "Open chat" }));
    const composer = await screen.findByRole("textbox", { name: "Chat message" });
    expect(body.querySelector(".game-log-scroll")).toBeNull();
    await userEvent.type(composer, "Anyone trading?");
    const logTab = screen.getByRole("tab", { name: "Game Log" });
    await userEvent.click(logTab);
    const log = body.querySelector(".game-log-scroll");
    await waitFor(() => expect(log.scrollTop).toBeGreaterThan(200));
    fireEvent.wheel(log, { deltaY: -500 });
    log.scrollTo({ top: 120, behavior: "instant" });
    fireEvent.scroll(log);
    await userEvent.click(screen.getByRole("tab", { name: "Chat" }));
    expect(log).not.toBeVisible();
    expect(screen.getByRole("textbox", { name: "Chat message" })).toHaveValue("Anyone trading?");
    await userEvent.click(logTab);
    expect(body.querySelector(".game-log-scroll")).toBe(log);
    expect(log.scrollTop).toBe(120);
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(log).not.toBeInTheDocument());
    canvasElement.dataset.feedAssertions = "passed";
  },
};

export const DesktopMatchConfirmation = {
  ...DesktopMatchFeed,
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement.ownerDocument.body);
    const trigger = await screen.findByRole("button", { name: "Resign match" });
    const restore = screen.queryByRole("button", { name: "Chat", exact: true });
    if (restore) await userEvent.click(restore);
    const composer = screen.getByRole("textbox", { name: "Chat message" });
    await userEvent.type(composer, "Anyone trading?");
    await userEvent.hover(trigger);
    await expect(await screen.findByRole("tooltip")).toHaveTextContent("Resign match");
    for (const dismiss of ["Cancel", "Escape"]) {
      await userEvent.click(trigger);
      // The first click must mount the same prompt as later clicks, without
      // waiting for a lazy boundary or imposing a machine-specific time limit.
      const prompt = screen.getByRole("alertdialog", { name: "Resign this match?" });
      const cancel = within(prompt).getByRole("button", { name: "Cancel" });
      await waitFor(() => expect(cancel).toHaveFocus());
      if (dismiss === "Cancel") await userEvent.click(cancel);
      else await userEvent.keyboard("{Escape}");
      await waitFor(() => expect(prompt).not.toBeInTheDocument());
      expect(trigger).toHaveFocus();
      expect(composer).toHaveValue("Anyone trading?");
    }
    canvasElement.dataset.resignAssertions = "passed";
  },
};

export const DesktopFeedInteractions = {
  ...DesktopMatchFeed,
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement);
    await screen.findByRole("region", { name: "Game feed" });
    for (const name of ["Game Log", "Chat"]) {
      const restore = screen.queryByRole("button", { name, exact: true });
      if (restore) await userEvent.click(restore);
    }
    const log = canvasElement.querySelector(".game-log-scroll");
    const atBottom = () => log.scrollHeight - log.scrollTop - log.clientHeight <= 2;
    await waitFor(() => expect(atBottom()).toBe(true));
    const latestButton = () => screen.queryByRole("button", { name: "Scroll to latest" });
    expect(latestButton()).not.toBeInTheDocument();
    fireEvent.wheel(log, { deltaY: -500 });
    log.scrollTo({ top: 120, behavior: "instant" });
    fireEvent.scroll(log);

    await userEvent.click(screen.getByRole("button", { name: "Minimize Chat" }));
    const chat = screen.getByRole("button", { name: "Chat", exact: true });
    expect(chat).not.toHaveAccessibleDescription("Unread messages");
    const page = within(canvasElement.ownerDocument.body);
    const tile = chat.closest("section");
    await waitFor(() => expect(tile.offsetWidth).toBe(tile.offsetHeight));
    expect(page.queryByRole("tooltip")).not.toBeInTheDocument();
    await userEvent.unhover(chat);
    await userEvent.hover(chat);
    await expect(await page.findByRole("tooltip")).toHaveTextContent("Chat");
    expect(tile.offsetWidth).toBe(tile.offsetHeight);
    await userEvent.unhover(chat);
    await waitFor(() => expect(page.queryByRole("tooltip")).not.toBeInTheDocument());
    await userEvent.click(screen.getByRole("button", { name: "Receive chat" }));
    await waitFor(() => expect(chat).toHaveAccessibleDescription("Unread messages"));
    await userEvent.click(chat);
    expect(chat).not.toHaveAccessibleDescription("Unread messages");
    expect(log.scrollTop).toBe(120);

    // Keyboard readers get the same return control without a pointer hover.
    log.focus({ preventScroll: true });
    await waitFor(() => expect(latestButton()).toBeVisible());
    const latest = latestButton();
    const centre = (el) => el.getBoundingClientRect().x + el.getBoundingClientRect().width / 2;
    expect(Math.abs(centre(latest) - centre(log))).toBeLessThan(1);
    await userEvent.click(latest);
    await waitFor(() => expect(atBottom()).toBe(true));
    await waitFor(() => expect(latestButton()).not.toBeInTheDocument());

    // Exercise the real arrival animation for both directions, including
    // when the transcript is full enough to scroll on the next message.
    const transcript = canvasElement.querySelector(".chat-panel-scroll");
    const composer = screen.getByRole("textbox", { name: "Chat message" });
    const width = transcript.clientWidth;
    const arrivals = [];
    const record = ({ target }) => {
      if (target.matches(".chat-panel-entry")) arrivals.push(target.textContent);
    };
    transcript.addEventListener("animationstart", record);
    try {
      await userEvent.click(screen.getByRole("button", { name: "Receive chat" }));
      await userEvent.type(composer, "Wood for ore?{enter}");
      await screen.findByText("Wood for ore?");
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        await waitFor(() => expect(arrivals).toEqual([
          expect.stringContaining("I can trade ore for wheat."),
          expect.stringContaining("Wood for ore?"),
        ]));
      }
      await waitFor(() => expect(transcript.scrollHeight - transcript.clientHeight - transcript.scrollTop).toBeLessThanOrEqual(2));
      expect(transcript.clientWidth).toBe(width);
    } finally {
      transcript.removeEventListener("animationstart", record);
    }
    canvasElement.dataset.feedAssertions = "passed";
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
    await expect(screen.getByRole("button", { name: "Open chat" })).toBeDisabled();
    log.focus();
    await userEvent.keyboard("{Enter}");
    await expect(await screen.findByRole("tab", { name: "Game Log", exact: true })).toBeVisible();
    await expect(screen.getByRole("tab", { name: "Chat", exact: true })).toHaveAttribute("aria-disabled", "true");
    await expect(screen.queryByRole("textbox", { name: "Chat message" })).not.toBeInTheDocument();
    canvasElement.dataset.feedAssertions = "passed";
  },
};
