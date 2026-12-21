import { useState } from "react";
import { expect, userEvent, waitFor, within } from "@storybook/test";
import { PostgameGameBoard } from "./PostgameGameBoard";
import { REPLAY_RAIL_MIN_WIDTH } from "./components/replayPanelLayout";
import { ReplayPageClient } from "./ReplayPageClient";
import { MatchAlertContext } from "../matches/alerts/MatchAlertProvider";
import { Button } from "../../ui/Button";
import { buildNotationReplayFile } from "../../../lib/replays/notationReplay";
import { getPlacementEffectDuration } from "../../../lib/shared/placementEffectTiming";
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
const participants = players => players.map(({ id, name, data }) => ({
  seatId: id, usernameSnapshot: name, avatarColorSnapshot: data.color, avatarEmojiSnapshot: data.emoji,
}));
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
    participants: participants(seats),
  },
  frames: [...sample.frames, final],
};
const liveProps = { moves: {}, events: {}, matchID, isConnected: true };

// This clip starts on the final turn, just before the roll, trade and city.
const citySeats = seats.map(seat => seat.id === "1"
  ? { ...seat, data: { ...seat.data, color: "red" } }
  : seat);
let cityClip;
function winningCityClip() {
  if (cityClip) return cityClip;
  const { frames } = buildNotationReplayFile(record);
  const turn = frames.at(-1).state.ctx.turn;
  cityClip = {
    replay: { ...payload.replay, participants: participants(citySeats) },
    frames: frames.filter(frame => frame.state.ctx.turn === turn).map(({ state, annotation }, index) => ({
      annotation, index, state: {
        ...state,
        G: { ...state.G, gameLog: state.G.gameLog.filter(row => row.turn === turn) },
      },
    })),
  };
  return cityClip;
}

// Notation stores settled positions. Include the live placement that owns
// the new city until its landing, just as the match server does.
function cityPlacement({ G, _stateID }) {
  const move = G.gameLog.findLast(row => row.type === "build:city");
  const duration = move ? getPlacementEffectDuration() : 0;
  const queue = move ? [{
    type: "placePiece", t: 0, endT: duration,
    payload: { pieceType: "city", id: move.data.nodeId, playerId: move.actorId },
  }] : [];
  return { effects: { data: { id: _stateID, duration, queue } } };
}

function LiveFinish({ playToFinish = false, winningCity, privateRoom, ranked, bot, spectator, paused, playerID = seats[0].id }) {
  const [finished, setFinished] = useState(!playToFinish);
  const { frames } = winningCity ? winningCityClip() : payload;
  const { state } = frames.at(finished ? -1 : -2);
  const players = winningCity ? citySeats : seats;
  return (
    <MatchAlertContext.Provider value={paused ? {
      preference: { state: "paused", pausedMatchId: matchID },
      resume: async () => ({ updated: false, error: "Could not resume alerts." }),
    } : {}}>
      <PostgameGameBoard {...liveProps} {...state} plugins={winningCity ? cityPlacement(state) : {}}
        matchData={players} playerID={spectator ? null : playerID} isPublicMatchmaking={ranked} isBotMatch={bot}
        returnMatchID={privateRoom ? matchID : null} />
      {!finished && (
        <Button className="fixed left-1/2 top-2 z-50" onClick={() => setFinished(true)}>
          {winningCity ? "Build winning city" : "Finish fixture"}
        </Button>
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
      if (String(input) === `/api/matches/${matchID}/rating`) return Response.json({ status: "unrated" });
      if (String(input) === "/api/matches/bot-opponents") {
        await new Promise(resolve => setTimeout(resolve, 1000));
        return Response.json({ opponents: [{ key: "fixture" }] });
      }
      if (String(input) === `/api/matches/${matchID}/return-to-lobby`) {
        await new Promise(resolve => setTimeout(resolve, 1100));
        return Response.json({ lobbyId: parameters.closedRoom ? null : "original-room" });
      }
      if (String(input) !== `/api/matches/${matchID}/replay`) return original.call(window, input, ...args);
      requests += 1;
      if (parameters.delayedArchive && requests <= 4) return new Response(null, { status: 202 });
      if (parameters.archiveError && requests <= 2) return Response.json({}, { status: 503 });
      return Response.json(parameters.winningCity ? winningCityClip() : payload);
    };
    return () => { window.fetch = original; };
  },
  render: (args, { parameters }) => <LiveFinish {...args} winningCity={parameters.winningCity} />,
};

export default meta;

const settled = dialog => waitFor(() => {
  expect(dialog).toBeVisible();
  expect(getComputedStyle(dialog).opacity).toBe("1");
});

export const FinishedMatch = {};
export const RankedFinish = { args: { ranked: true } };
export const SpectatorFinish = { args: { ranked: true, spectator: true } };
export const BotFinish = { args: { bot: true } };
export const PausedAlerts = { args: { ranked: true, paused: true } };
export const ResultToStats = {
  play: async ({ canvasElement }) => {
    const body = canvasElement.ownerDocument.body;
    const screen = within(body);
    const result = await screen.findByRole("dialog", { name: /wins?/i }, { timeout: 5000 });
    await settled(result);
    expect(within(result).getByRole("button", { name: "Back home" })).toBeEnabled();
    expect(within(result).queryByRole("button", { name: "View replay" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Match statistics" })).not.toBeInTheDocument();

    // Keep the board covered on the way in. On dismissal only the replay
    // should come into view, even while the live board hands off its archive.
    let frame;
    let closingSheet = null;
    let uncovered = false;
    let resultReappeared = false;
    const sample = () => {
      const painted = Array.from(body.querySelectorAll('[role="dialog"]')).filter(
        panel => panel.getClientRects().length && Number(getComputedStyle(panel).opacity) > 0
      );
      if (!closingSheet && !painted.length) uncovered = true;
      if (closingSheet && painted.some(panel => panel !== closingSheet)) resultReappeared = true;
      frame = requestAnimationFrame(sample);
    };
    sample();
    try {
      await userEvent.click(within(result).getByRole("button", { name: "Match stats" }));
      const stats = await screen.findByRole("dialog", { name: "Match stats" });
      await settled(stats);
      const close = within(stats).getByRole("button", { name: "Close match stats" });
      expect(close).toHaveFocus();
      expect(within(stats).queryByRole("button", { name: "Back home" })).toBeNull();
      await waitFor(() => expect(result).not.toBeInTheDocument());
      closingSheet = stats;
      await userEvent.keyboard("{Enter}");
      await waitFor(() => expect(stats).not.toBeVisible());
      expect(screen.queryByRole("dialog", { name: /wins?/i })).not.toBeInTheDocument();
      const seek = await screen.findByRole("slider", { name: "Seek through the match" });
      const last = Number(seek.value);
      await userEvent.keyboard("{ArrowLeft}");
      await waitFor(() => expect(seek).toHaveValue(String(last - 1)));
      expect(uncovered).toBe(false);
      expect(resultReappeared).toBe(false);
    } finally {
      cancelAnimationFrame(frame);
    }
    // Reopening should never show a dimmed board before the result starts appearing.
    let dimmedAlone = false;
    const backdrop = body.querySelector(".match-review-backdrop");
    const sampleEntry = () => {
      const card = screen.queryByRole("dialog", { name: /wins?/i });
      if (Number(getComputedStyle(backdrop).opacity) > 0 && (!card || Number(getComputedStyle(card).opacity) === 0)) {
        dimmedAlone = true;
      }
      frame = requestAnimationFrame(sampleEntry);
    };
    sampleEntry();
    try {
      await userEvent.click(screen.getByRole("button", { name: "Open game results" }));
      const returned = await screen.findByRole("dialog", { name: /wins?/i });
      await settled(returned);
      expect(within(returned).getByRole("button", { name: "Match stats" })).toHaveFocus();
      expect(within(returned).queryByRole("button", { name: /back to replay/i })).not.toBeInTheDocument();
      expect(dimmedAlone).toBe(false);
    } finally {
      cancelAnimationFrame(frame);
    }
    canvasElement.dataset.handoff = "passed";
  },
};

export const WinningMove = { args: { playToFinish: true } };
export const WinningCity = {
  args: { playToFinish: true, privateRoom: true },
  parameters: { winningCity: true },
};
export const OpponentWins = {
  args: { ...WinningCity.args, playerID: citySeats[1].id },
  parameters: WinningCity.parameters,
};
export const PreparingArchive = { parameters: { delayedArchive: true } };
export const ArchiveRetry = { parameters: { archiveError: true } };

export const PrivateRoom = { args: { privateRoom: true } };

export const FirstDismissal = {
  args: WinningCity.args,
  parameters: { ...WinningCity.parameters, viewport: { defaultViewport: "settlehexDesktop" } },
  play: async ({ canvasElement }) => {
    const doc = canvasElement.ownerDocument;
    const screen = within(doc.body);
    await userEvent.click(screen.getByRole("button", { name: "Build winning city" }));
    const animated = !doc.hidden && !doc.defaultView.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (animated) {
      await waitFor(() => expect(doc.querySelector("[data-winner-wave]")).not.toBeNull(), { timeout: 3000 });
      await waitFor(() => expect(doc.querySelector("[data-win-confetti]")).not.toBeNull(), { timeout: 2200 });
      expect(doc.querySelector("[data-winner-avatar]")).toHaveAttribute("data-seat-avatar", citySeats[0].id);
      expect(screen.queryByRole("dialog", { name: /wins?/i })).toBeNull();
      expect(screen.queryByText("Results")).toBeNull();
      expect(screen.queryByText("Replay")).toBeNull();
    }
    const result = await screen.findByRole("dialog", { name: /wins?/i }, { timeout: 5000 });
    expect(doc.querySelector("[data-winner-wave], [data-winner-avatar]")).toBeNull();
    expect(Boolean(doc.querySelector("[data-win-confetti]"))).toBe(animated);
    const desktop = doc.defaultView.innerWidth >= REPLAY_RAIL_MIN_WIDTH;
    if (desktop) {
      // These are visible through the backdrop, outside the dialog's focus trap.
      await waitFor(() => {
        for (const label of ["Results", "Stats", "Exit"]) {
          expect(screen.getByText(label)).toBeVisible();
        }
      });
      const header = screen.getByText("Replay").closest("button");
      expect(header).toHaveAttribute("aria-expanded", "false");
      expect(header.closest("[inert]")).not.toBeNull();
    }
    await userEvent.click(within(result).getByRole("button", { name: "Close result" }));
    if (!desktop) {
      expect(await screen.findByRole("button", { name: "Open replay tray" })).toBeVisible();
      return;
    }
    const seek = await screen.findByRole("slider", { name: "Seek through the match" });
    expect(seek).toHaveValue(seek.max);
    await userEvent.click(screen.getByRole("button", { name: "Minimize replay panel" }));
    await userEvent.click(screen.getByRole("button", { name: "Open game results" }));
    await settled(await screen.findByRole("dialog", { name: /wins?/i }));
    expect(doc.querySelector("[data-win-confetti], [data-winner-avatar], [data-winner-wave]")).toBeNull();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.getByRole("button", { name: "Restore replay panel" })).toBeVisible());
  },
};

// Reopen the same finish through the archive route, with the same player.
export const ArchivedResults = {
  render: ({ privateRoom }) => (
    <MatchAlertContext.Provider value={{}}>
      <ReplayPageClient {...payload} initialPerspectivePlayerID={seats[0].id}
        returnMatchID={privateRoom ? matchID : null} />
    </MatchAlertContext.Provider>
  ),
  play: async ({ canvasElement, args }) => {
    const screen = within(canvasElement.ownerDocument.body);
    await userEvent.click(await screen.findByRole("button", { name: "Open game results" }));
    const card = within(await screen.findByRole("dialog", { name: /wins?/i }));
    await waitFor(() => expect(card.getByRole("button", { name: "Match stats" })).toHaveFocus());
    expect(card.queryByRole("button", { name: "Back home" })).toBeNull();
    expect(card.queryByRole("button", { name: "View replay" })).toBeNull();
    if (args.privateRoom) {
      expect(card.getByRole("button", { name: "Return to lobby" })).toBeEnabled();
    } else {
      expect(card.queryByRole("button", { name: "Return to lobby" })).toBeNull();
    }
  },
};

export const ArchivedRoomResults = {
  ...ArchivedResults,
  args: { privateRoom: true },
};

export const ClosedRoom = {
  args: { privateRoom: true },
  parameters: { closedRoom: true },
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement.ownerDocument.body);
    const result = await screen.findByRole("dialog", { name: /wins|win/i }, { timeout: 5000 });
    const card = within(result);
    expect(card.queryByRole("button", { name: "View replay" })).toBeNull();
    await userEvent.click(card.getByRole("button", { name: "Play again" }));
    await waitFor(() => expect(card.getByRole("button", { name: "Match stats" })).toBeDisabled());
    expect(card.getByRole("button", { name: "Close result" })).toBeDisabled();
    await card.findByText(/lobby is no longer available/i, {}, { timeout: 3000 });
    expect(card.getByRole("button", { name: "Play again" })).toBeEnabled();
    expect(card.getByRole("button", { name: "Back home" })).toBeEnabled();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.getByRole("button", { name: "Open game results" })).toBeVisible());
  },
};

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
    const tray = await screen.findByRole("button", { name: "Open replay tray" });
    expect(screen.queryByRole("dialog", { name: /wins?/i })).not.toBeInTheDocument();
    const topStats = screen.getByRole("button", { name: "Open match stats" });
    await userEvent.click(topStats);
    await screen.findByRole("dialog", { name: "Match stats" });
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(topStats).toHaveFocus());
    expect(tray).toBeVisible();
    await userEvent.click(tray);
    const seek = () => screen.getByRole("slider", { name: "Seek through the match" });
    const cursor = seek().value;
    const shortcut = statsButton();
    await userEvent.click(shortcut);
    const sheet = await screen.findByRole("dialog", { name: "Match stats" });
    await userEvent.click(within(sheet).getByRole("button", { name: "Close match stats" }));
    await waitFor(() => expect(shortcut).toHaveFocus());
    expect(seek()).toHaveValue(cursor);
    await userEvent.click(screen.getByRole("button", { name: "Open game results" }));
    await waitFor(() => expect(statsButton()).toBeVisible());
    await userEvent.click(screen.getByRole("button", { name: "Close result" }));
    await waitFor(() => expect(seek()).toHaveValue(cursor));
  },
};
