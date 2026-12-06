import { useState } from "react";
import { expect, userEvent, waitFor, within } from "@storybook/test";
import { PostgameGameBoard } from "./PostgameGameBoard";
import { MatchAlertContext } from "../matches/alerts/MatchAlertProvider";
import { Button } from "../../ui/Button";
import { buildNotationReplayFile } from "../../../lib/replays/notationReplay";
import record from "../../../docs/notation/examples/settlehex-complete.han.json";

// A recorded opening followed by a resignation keeps both sides of the archive
// handover on the same board and gives the live fixture a short replay.
const matchID = "storybook-live-finish";
const prefix = { ...record, coverage: "prefix", result: null, actions: record.actions.slice(0, 85) };
delete prefix.annotations;
const sample = buildNotationReplayFile(prefix);
const previous = sample.frames.at(-1);
const gameover = { winnerId: "1", reason: "Resignation" };
const final = {
  ...previous,
  index: previous.index + 1,
  annotation: { label: "HarbourFox wins by resignation" },
  state: {
    ...previous.state,
    _stateID: previous.state._stateID + 1,
    ctx: { ...previous.state.ctx, gameover },
    G: { ...previous.state.G, core: { ...previous.state.G.core, gameOver: gameover } },
  },
};
const seats = [
  { id: "1", name: "HarbourFox", data: { color: "white", emoji: "🦊" } },
  { id: "2", name: "BrickAndMortar", data: { color: "royal", emoji: "🧱" } },
  { id: "3", name: "RoadScholar", data: { color: "green", emoji: "🛣️" } },
];
const payload = {
  replay: {
    isComplete: true,
    match: {
      bgioMatchId: matchID,
      winnerSeatId: "1",
      playerCount: 3,
      startedAt: "2026-12-01T10:00:00Z",
      finishedAt: "2026-12-01T10:12:31Z",
    },
    participants: seats.map(({ id, name, data }) => ({
      seatId: id, usernameSnapshot: name, avatarColorSnapshot: data.color,
      avatarEmojiSnapshot: data.emoji,
    })),
  },
  frames: [...sample.frames, final],
};
const liveProps = {
  moves: {}, events: {}, plugins: {}, playerID: "1", matchID, matchData: seats, isConnected: true,
};

function LiveFinish({ playToFinish = false }) {
  const [finished, setFinished] = useState(!playToFinish);
  return (
    <MatchAlertContext.Provider value={{}}>
      <PostgameGameBoard {...liveProps} {...(finished ? final : previous).state} />
      {!finished && (
        <Button className="fixed left-1/2 top-2 z-50" onClick={() => setFinished(true)}>Finish fixture</Button>
      )}
    </MatchAlertContext.Provider>
  );
}

const meta = {
  title: "Composed Surfaces/Postgame & Replay/Live Finish",
  parameters: { layout: "fullscreen" },
  beforeEach: ({ parameters }) => {
    const original = window.fetch;
    let requests = 0;
    window.fetch = async (input, ...args) => {
      if (String(input) !== `/api/matches/${matchID}/replay`) return original.call(window, input, ...args);
      requests += 1;
      if (parameters.delayedArchive && requests <= 4) return new Response(null, { status: 202 });
      if (parameters.archiveError && requests <= 2) return Response.json({}, { status: 503 });
      return Response.json(payload);
    };
    return () => { window.fetch = original; };
  },
  render: (args) => <LiveFinish {...args} />,
};

export default meta;

export const FinishedMatch = {};
export const WinningMove = { args: { playToFinish: true } };
export const PreparingArchive = { parameters: { delayedArchive: true } };
export const ArchiveRetry = { parameters: { archiveError: true } };

export const PhoneFinish = {
  args: { playToFinish: true },
  parameters: { viewport: { defaultViewport: "settlehexMobile" } },
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement.ownerDocument.body);
    await userEvent.click(screen.getByRole("button", { name: "Finish fixture" }));
    const statsButton = () => screen.getByRole("button", { name: "Match stats" });
    await waitFor(() => expect(statsButton()).toBeVisible(), { timeout: 5000 });
    await userEvent.click(statsButton());
    await waitFor(() => expect(screen.getByRole("region", { name: "Match statistics" })).toBeVisible());
    await userEvent.click(screen.getByRole("button", { name: "Close match stats" }));
    await waitFor(() => expect(statsButton()).toBeVisible());
    await userEvent.click(screen.getByRole("button", { name: "Close result" }));
    const tray = await screen.findByRole("button", { name: "Open replay tray" });
    await userEvent.click(tray);
    const seek = () => screen.getByRole("slider", { name: "Seek through the match" });
    const cursor = seek().value;
    await userEvent.click(screen.getByRole("button", { name: "Open game results" }));
    await waitFor(() => expect(statsButton()).toBeVisible());
    await userEvent.click(screen.getByRole("button", { name: "Close result" }));
    await waitFor(() => expect(seek()).toHaveValue(cursor));
  },
};
