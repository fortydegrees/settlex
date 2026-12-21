import { Profiler } from "react";
import { ReplayPageClient } from "./ReplayPageClient";
import { PostgameGameBoard } from "./PostgameGameBoard";
import { buildNotationReplayFile } from "../../../lib/replays/notationReplay";
import { MatchAlertContext } from "../matches/alerts/MatchAlertProvider";
import record from "../../../docs/notation/examples/settlehex-complete.han.json";
import { expect, fireEvent, fn, userEvent, waitFor, within } from "@storybook/test";

const participants = ["HarbourFox", "BrickAndMortar", "RoadScholar"].map((name, index) => ({
  seatId: String(index),
  usernameSnapshot: name,
  avatarColorSnapshot: ["sky", "orange", "green"][index],
  avatarEmojiSnapshot: ["🦊", "🧱", "🛣️"][index],
  result: index === 0 ? "win" : "loss",
}));
const replay = {
  match: { replayId: "notation-example", bgioMatchId: "notation-example", playerCount: 3, winnerSeatId: "0" },
  participants,
  chatMessages: [],
  isComplete: true,
  source: { kind: "notation" },
};

const meta = {
  title: "Composed Surfaces/Postgame & Replay/Notation Archive",
  parameters: { layout: "fullscreen" },
  decorators: [(Story) => <MatchAlertContext.Provider value={{}}><Story /></MatchAlertContext.Provider>],
};

export default meta;

// The actual archive page client expands the compact record, then renders the
// real board, timeline, log and perspective controls. No recording importer.
export const Complete = {
  render: () => <ReplayPageClient replay={replay} record={record} initialPerspectivePlayerID="0" />,
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement);
    expect(screen.queryByRole("img", { name: /Die showing/ })).not.toBeInTheDocument();
    for (let index = 0; index < 13; index += 1) {
      await userEvent.click(screen.getByRole("button", { name: "Next event", exact: true }));
    }
    await waitFor(() => expect(screen.getByRole("img", { name: "Die showing 4" })).toBeVisible());
    expect(screen.getByRole("img", { name: "Die showing 3" })).toBeVisible();
    screen.getByLabelText("BrickAndMortar hand").focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("slider", { name: "Seek through the match" })).toHaveValue("13");
  },
};

export const Middle = {
  render: () => <ReplayPageClient replay={replay} record={record} initialFrameIndex={1200} initialPerspectivePlayerID="0" />,
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement.ownerDocument.body);
    if (screen.queryByRole("button", { name: "Open replay tray" })) {
      await userEvent.click(screen.getByRole("button", { name: "Open replay tray" }));
    }
    expect(await screen.findByRole("slider", { name: "Seek through the match" })).toHaveValue("1200");
  },
};

export const StableStepping = {
  render: () => <ReplayPageClient replay={replay} record={record} initialFrameIndex={556} initialPerspectivePlayerID="0" />,
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement.ownerDocument.body);
    const tray = screen.queryByRole("button", { name: "Open replay tray" });
    if (tray) await userEvent.click(tray);
    const seek = await screen.findByRole("slider", { name: "Seek through the match" });
    const step = screen.getAllByRole("button", { name: "Next event" }).at(-1);
    const y = step.getBoundingClientRect().top;
    for (const index of [557, 558]) {
      await userEvent.click(step);
      await waitFor(() => expect(seek).toHaveValue(String(index)));
      expect(step.getBoundingClientRect().top).toBeCloseTo(y, 0);
    }
  },
};

export const Terminal = {
  render: () => <ReplayPageClient replay={replay} record={record} initialFrameIndex={2541} initialPerspectivePlayerID="0" />,
};

const prefix = { ...record, coverage: "prefix", result: null, actions: record.actions.slice(0, 12) };
delete prefix.annotations;
const prefixPayload = buildNotationReplayFile(prefix);
export const SetupPrefix = {
  render: () => <PostgameGameBoard initialReplayPayload={prefixPayload} initialFrameIndex={12} />,
};

// A short prefix provides several screens of moves without loading the full archive.
const logPayload = buildNotationReplayFile({ ...prefix, actions: record.actions.slice(0, 120) });
export const FoldedGameLog = {
  render: () => <PostgameGameBoard initialReplayPayload={logPayload} initialFrameIndex={0} />,
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement);
    const seek = await screen.findByRole("slider", { name: "Seek through the match" });
    const minimize = screen.queryByRole("button", { name: "Minimize Game Log" });
    if (minimize) await userEvent.click(minimize);
    const restore = screen.getByRole("button", { name: "Game Log" });
    const tile = restore.closest("section");
    await waitFor(() => expect(tile.offsetWidth).toBe(tile.offsetHeight));
    // Jump to the robber move, past several screens of history.
    fireEvent.change(seek, { target: { value: "103" } });
    await waitFor(() => expect(seek).toHaveValue("103"));

    // A synthetic click on a scrolled-away button can still pass. Check the
    // actual target under the pointer before using it to open the log.
    const rect = tile.getBoundingClientRect();
    const hit = canvasElement.ownerDocument.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
    expect(hit?.closest("button") === restore).toBe(true);
    await userEvent.click(restore);
    await waitFor(() => {
      const row = tile.querySelector('[aria-current="step"]');
      expect(row).toBeVisible();
      const bounds = tile.getBoundingClientRect();
      expect(row.getBoundingClientRect().top).toBeGreaterThanOrEqual(bounds.top);
      expect(row.getBoundingClientRect().bottom).toBeLessThanOrEqual(bounds.bottom);
    });
    canvasElement.dataset.foldedLog = "passed";
  },
};

const firstRollPayload = buildNotationReplayFile({
  ...prefix,
  actions: record.actions.slice(0, 18),
});

export const ChatByTurn = {
  render: () => <PostgameGameBoard initialReplayPayload={{
    ...firstRollPayload,
    replay: {
      ...firstRollPayload.replay,
      chatMessages: [
        { id: "chat-1", actorId: "0", message: "Good luck!", turn: 1 },
        { id: "chat-2", actorId: "1", message: "Thanks!", turn: 2 },
      ],
    },
  }} initialFrameIndex={11} />,
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement);
    await expect(await screen.findByText("Chat starts on turn 1.")).toBeVisible();
    const next = screen.getByRole("button", { name: "Next turn", exact: true });
    await userEvent.click(next);
    await expect(await screen.findByText(/Good luck!/)).toBeVisible();
    expect(screen.queryByText(/Thanks!/)).not.toBeInTheDocument();
    await userEvent.click(next);
    await expect(await screen.findByText(/Thanks!/)).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Previous turn", exact: true }));
    await waitFor(() => expect(screen.queryByText(/Thanks!/)).not.toBeInTheDocument());
    expect(screen.getByText(/Good luck!/)).toBeVisible();
    canvasElement.dataset.chatAssertions = "passed";
  },
};

export const FrameFollowsCursor = {
  args: { onDiceFrameCommit: fn() },
  render: ({ onDiceFrameCommit }, { canvasElement }) => (
    <Profiler
      id="Archived replay"
      onRender={() => {
        const cursor = canvasElement.querySelector('input[aria-label="Seek through the match"]');
        if (cursor?.value !== "13") return;
        const dice = canvasElement.querySelectorAll('[role="img"][aria-label^="Die showing"]');
        onDiceFrameCommit(Array.from(dice, (die) => die.getAttribute("aria-label")));
      }}
    >
      <PostgameGameBoard
        initialReplayPayload={firstRollPayload}
        initialFrameIndex={12}
        initialPerspectivePlayerID={firstRollPayload.replay.participants[0].seatId}
      />
    </Profiler>
  ),
  play: async ({ args, canvasElement }) => {
    const screen = within(canvasElement);
    expect(screen.getByRole("slider", { name: "Seek through the match" })).toHaveValue("12");
    args.onDiceFrameCommit.mockClear();
    await userEvent.keyboard("{ArrowRight}");
    await waitFor(() => expect(screen.getByRole("slider", { name: "Seek through the match" })).toHaveValue("13"));
    // The first commit at the roll must already show its dice.
    expect(args.onDiceFrameCommit).toHaveBeenNthCalledWith(1, ["Die showing 4", "Die showing 3"]);
  },
};

// A real neutral replay exercises feed access without mounting a local HUD.
export const NeutralFeedAccess = {
  parameters: { viewport: { defaultViewport: "settlehexMobile" } },
  render: () => <ReplayPageClient replay={{
    ...replay, chatMessages: [{ id: "chat-1", actorId: "0", message: "Good luck!", turn: 1 }],
  }} record={record} initialFrameIndex={1200} />,
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement.ownerDocument.body);
    const log = await screen.findByRole("button", { name: "Open game log", exact: true });
    log.focus();
    await userEvent.keyboard("{Enter}");
    await expect(await screen.findByRole("tab", { name: "Game Log", exact: true })).toBeVisible();
    await userEvent.click(screen.getByRole("tab", { name: "Chat", exact: true }));
    await expect(await screen.findByText("Good luck!")).toBeVisible();
    await expect(screen.queryByRole("textbox", { name: "Chat message" })).not.toBeInTheDocument();
    await expect(screen.queryByRole("button", { name: "Roll dice", exact: true })).not.toBeInTheDocument();
    await expect(screen.queryByRole("button", { name: "Hold to end turn", exact: true })).not.toBeInTheDocument();
    canvasElement.dataset.feedAssertions = "passed";
  },
};
