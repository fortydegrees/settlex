import React, { useState } from "react";
import { flushSync } from "react-dom";
import { expect, fireEvent, userEvent, waitFor, within } from "@storybook/test";
import { ChatPanel } from "./ChatPanel";
import { useChatDraft } from "./useChatDraft";
import { ChatMuteContext, useChatMutes } from "./PlayerChatMenu";
import { GameLogPanel } from "./GameLogPanel";
import { Button } from "../../../ui/Button";

const meta = {
  title: "Composed Surfaces/Gameplay/Game Feeds",
  parameters: { layout: "fullscreen" },
};

export default meta;

const playerMap = {
  "0": { name: "HarbourFox", emoji: "🦊", color: "blue" },
  "1": { name: "MountainBuilder", emoji: "🐻", color: "rose" },
};
const messages = [
  { id: "m1", sender: "0", payload: "Good luck!" },
  { id: "m2", sender: "1", payload: "Thanks! That wheat port could be useful later." },
];
const logEntries = [
  { id: "settlement", type: "build:settlement", actorId: "0" },
  { id: "resources", type: "resource:gain", actorId: "0", data: { resources: { Wood: 1, Wheat: 2, Ore: 1 } } },
  { id: "phase", type: "phase:main" },
  { id: "roll", type: "roll", actorId: "1", data: { dice: [3, 4] } },
  { id: "robber", type: "robber:move", actorId: "1", data: { tileResource: "Wood", tileNumber: 11 } },
  { id: "trade", type: "trade:maritime", actorId: "0", data: { give: { Wheat: 2 }, receive: { Ore: 1 } } },
  { id: "dev", type: "dev:play", actorId: "0", data: { cardType: "yearOfPlenty" } },
  { id: "disconnect", type: "server:disconnect", data: { playerId: "1" } },
  { id: "reconnect", type: "server:reconnect", data: { playerId: "1" } },
];

// Only fixture transport/state is local; panels, formatting and scroll behavior
// are the production owners. Surrounding chrome is cataloged in GameChrome;
// integrated placement and board coexistence are checked in the sandbox.
const frameClassName = "settlehex-ui-hud flex h-[26rem] min-h-0 flex-col overflow-hidden select-text";
const stage = (children) => (
  <div className="mx-auto w-full max-w-md p-ui-4 sm:p-ui-6">{children}</div>
);

function ChatFixture({ initialMessages = messages, readOnly = false, players = playerMap, draft, onDraftChange }) {
  const [chatMessages, setChatMessages] = useState(initialMessages);
  const chat = useChatMutes(readOnly ? null : "story:live-chat");
  return stage(
    <ChatMuteContext.Provider value={chat}>
      <ChatPanel
        draft={draft}
        onDraftChange={onDraftChange}
        playerID={readOnly ? null : "0"}
        playerMap={players}
        themeId="classic"
        chatMessages={chatMessages}
        sendChatMessage={readOnly ? undefined : (payload) => setChatMessages((current) => [
          ...current,
          { id: `local-${current.length}`, sender: "0", payload },
        ])}
        panelClassName={frameClassName}
      />
    </ChatMuteContext.Provider>
  );
}

export const LiveChat = {
  render: () => <ChatFixture />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const composer = canvas.getByRole("textbox", { name: "Chat message" });
    await userEvent.type(composer, "See you at the wheat port!{enter}");
    await waitFor(() => expect(canvas.getByText("See you at the wheat port!")).toBeVisible());
    await expect(composer).toHaveValue("");
  },
};

export const ChatSendFailure = {
  render: () => stage(
    <ChatPanel playerID="0" playerMap={playerMap} chatMessages={messages} panelClassName={frameClassName}
      sendChatMessage={async () => {
        await new Promise(resolve => setTimeout(resolve, 550));
        throw new Error("Couldn’t send. Try again.");
      }} />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const input = canvas.getByRole("textbox", { name: "Chat message" });
    await userEvent.type(input, "Hello{enter}");
    const notice = await canvas.findByRole("alert");
    expect(notice).toHaveTextContent("Couldn’t send. Try again.");
    expect(input).toHaveValue("Hello");
    await userEvent.clear(input);
    await waitFor(() => expect(notice).not.toBeInTheDocument());
    expect(input).toHaveFocus();
  },
};

// Simulate a false positive so the notice can be exercised without
// displaying offensive text in the component catalogue.
const recoverableText = "Anyone want to trade a brick for some ore?";
function BlockedChatFixture() {
  const [draft, setDraft] = useChatDraft();
  return <>
    {stage(<Button onClick={() => setDraft({ text: "", blockedText: recoverableText })}>Simulate block</Button>)}
    <ChatFixture draft={draft} onDraftChange={setDraft} />
  </>;
}

export const BlockedChat = {
  render: () => <BlockedChatFixture />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const input = canvas.getByRole("textbox", { name: "Chat message" });
    const block = () => userEvent.click(canvas.getByRole("button", { name: "Simulate block" }));
    const dismissed = (timeout = 1000) => waitFor(() => expect(canvas.queryByRole("alert")).not.toBeInTheDocument(), { timeout });
    await block();
    expect(input).toHaveValue("");
    await userEvent.click(await canvas.findByRole("button", { name: "Edit" }));
    expect(input).toHaveFocus();
    expect(input).toHaveValue(recoverableText);
    await dismissed();
    await block();
    await userEvent.type(input, "Good game");
    await dismissed();
    expect(input).toHaveValue("Good game");
    await block();
    expect(await canvas.findByRole("alert")).toBeInTheDocument();
    await dismissed(6500);
    expect(input).toHaveValue("");
    expect(canvas.queryByText(recoverableText)).not.toBeInTheDocument();
  },
};

export const EmptyChat = {
  render: () => <ChatFixture initialMessages={[]} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("No messages yet.")).toBeVisible();
    await expect(canvas.getByRole("textbox", { name: "Chat message" })).toBeEnabled();
  },
};

export const ReadOnlyChat = {
  render: () => <ChatFixture readOnly />,
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByRole("textbox", { name: "Chat message" })).not.toBeInTheDocument();
  },
};

export const LongTranscript = {
  render: () => <ChatFixture
    players={{ ...playerMap, "1": { ...playerMap["1"], name: "MountainBuilderWithoutSpaces" } }}
    initialMessages={Array.from({ length: 18 }, (_, index) => ({
      id: `long-${index}`,
      sender: String(index % 2),
      payload: index % 3 === 0
        ? "A".repeat(280)
        : "I was considering the wheat port, but the road beside the forest also looks promising. Which way will you go?",
    }))}
  />,
};

export const LogEntries = {
  render: () => stage(<GameLogPanel
    rootClassName="w-full"
    panelClassName={frameClassName}
    entries={logEntries}
    playerMap={playerMap}
    themeId="classic"
  />),
};

function SelectableLogFixture() {
  const [activeEntryKey, setActiveEntryKey] = useState("roll");
  return stage(<>
    <GameLogPanel
      rootClassName="w-full"
      panelClassName={frameClassName}
      entries={logEntries}
      activeEntryKey={activeEntryKey}
      onEntrySelect={setActiveEntryKey}
      playerMap={playerMap}
      themeId="classic"
    />
    <p className="mt-ui-3 type-caption text-ink-secondary" role="status">Selected event: {activeEntryKey}</p>
  </>);
}

export const SelectableReplayLog = {
  render: () => <SelectableLogFixture />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const robber = canvas.getByRole("button", { name: /moved the robber/ });
    await userEvent.click(robber);
    await expect(robber).toHaveAttribute("aria-current", "step");
    const trade = canvas.getByRole("button", { name: /traded/ });
    trade.focus();
    await userEvent.keyboard("{Enter}");
    await expect(canvas.getByRole("status")).toHaveTextContent("Selected event: trade");
    robber.focus();
    await userEvent.keyboard(" ");
    await expect(canvas.getByRole("status")).toHaveTextContent("Selected event: robber");
  },
};

// Exercise the production send-to-scroll bridge after the reader scrolls away.
export const SendingResumesScrolling = {
  render: () => <ChatFixture initialMessages={Array.from({ length: 30 }, (_, index) => ({
    id: `history-${index}`,
    sender: String(index % 2),
    payload: `Earlier message ${index + 1}`,
  }))} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const composer = canvas.getByRole("textbox", { name: "Chat message" });
    const transcript = canvasElement.querySelector(".chat-panel-scroll");
    await waitFor(() => expect(transcript.scrollTop).toBeGreaterThan(0));

    fireEvent.wheel(transcript, { deltaY: -1000 });
    transcript.scrollTop = 0;
    await userEvent.type(composer, "Back at the latest message{enter}");

    await waitFor(() => expect(canvas.getByText("Back at the latest message")).toBeVisible());
    await expect(composer).toHaveValue("");
    await waitFor(() => expect(
      transcript.scrollTop + transcript.clientHeight
    ).toBeGreaterThanOrEqual(transcript.scrollHeight - 1));
  },
};

function FeedMotionFixture() {
  const [chat, setChat] = useState(Array.from({ length: 25 }, (_, i) => ({
    id: `history-${i}`, sender: String(i % 2), payload: `Earlier message ${i + 1}: considering the wheat port.`,
  })));
  const [log, setLog] = useState(logEntries);
  const [replay, setReplay] = useState(false);
  const [active, setActive] = useState('roll');
  // Reproduce the last scroll event from the previous message arriving
  // after the next row has changed the layout, before the browser paints.
  const fixture = React.useRef(null);
  React.useLayoutEffect(() => {
    if (chat.at(-1).id.startsWith('live-')) {
      fixture.current.querySelector('.chat-panel-scroll').dispatchEvent(new Event('scroll'));
    }
  }, [chat]);
  return <div ref={fixture} className="mx-auto max-w-5xl p-ui-4">
    <div className="mb-ui-4 flex flex-wrap gap-ui-2">
      <Button onClick={() => setChat((rows) => [...rows, { id: `live-${rows.length}`, sender: '1', payload: 'New live message' }])}>Receive message</Button>
      <Button onClick={() => setChat((rows) => [...rows, ...[1, 2].map((n) => ({ id: `batch-${rows.length}-${n}`, sender: '0', payload: `Loaded history ${n}` }))])}>Load history batch</Button>
      <Button onClick={() => setReplay((value) => !value)}>{replay ? 'Use live log' : 'Use replay log'}</Button>
      <Button onClick={() => setLog((rows) => [...rows, { id: `roll-${rows.length}`, type: 'roll', actorId: '0', data: { dice: [2, 5] } }])}>Append log row</Button>
      <Button onClick={() => setLog((rows) => rows.slice(0, -1))}>Seek backward</Button>
    </div>
    <div className="grid gap-ui-4 md:grid-cols-2">
      <ChatPanel playerID="0" playerMap={playerMap} themeId="classic" chatMessages={chat}
        sendChatMessage={(payload) => setChat((rows) => [...rows, { id: `sent-${rows.length}`, sender: '0', payload }])}
        panelClassName={frameClassName} />
      <GameLogPanel entries={log} playerMap={playerMap} themeId="classic" rootClassName="w-full"
        arrivalMode={replay ? 'quiet' : 'live'} activeEntryKey={replay ? active : null}
        onEntrySelect={replay ? setActive : undefined} panelClassName={frameClassName} />
    </div>
  </div>;
}

export const SharedMotionUpdates = {
  render: () => <FeedMotionFixture />,
  play: async ({ canvasElement }) => {
    delete canvasElement.dataset.motionContract;
    const screen = within(canvasElement);
    const arrivals = () => canvasElement.querySelectorAll('[data-feed-arrival="true"]');
    expect(arrivals()).toHaveLength(0);
    const viewport = canvasElement.querySelector('.chat-panel-scroll');
    const receive = screen.getByRole('button', { name: 'Receive message' });
    // Let the last animation frame finish before simulating the wheel.
    const atBottom = () => viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop < 1;
    await waitFor(() => expect(atBottom()).toBe(true));
    const height = viewport.scrollHeight;
    await userEvent.click(receive);
    await userEvent.click(receive);
    expect(viewport.scrollHeight).toBeGreaterThan(height);
    await waitFor(() => expect(atBottom()).toBe(true));

    // Simulate reading earlier messages, including the existing manual-scroll signal.
    viewport.dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaY: -400 }));
    viewport.scrollTo({ top: 0, behavior: 'instant' });
    fireEvent.scroll(viewport);
    await userEvent.click(receive);
    expect(arrivals()).toHaveLength(1);
    expect(viewport.scrollTop).toBe(0);
    await userEvent.click(screen.getByRole('button', { name: 'Load history batch' }));
    expect(arrivals()).toHaveLength(0);
    expect(viewport.scrollTop).toBe(0);
    await userEvent.click(screen.getByRole('button', { name: 'Append log row' }));
    expect(arrivals()).toHaveLength(1);
    await userEvent.click(screen.getByRole('button', { name: 'Use replay log' }));
    expect(arrivals()).toHaveLength(0);
    await userEvent.click(screen.getByRole('button', { name: 'Seek backward' }));
    const replayViewport = canvasElement.querySelector('.game-log-scroll');
    replayViewport.scrollTo({ top: 0, behavior: 'instant' });
    await userEvent.click(screen.getByRole('button', { name: 'Append log row' }));
    expect(arrivals()).toHaveLength(0);
    // History/replay does not follow the live tail, even without a wheel pause.
    expect(replayViewport.scrollTop).toBe(0);
    const robber = screen.getByRole('button', { name: /moved the robber/ });
    await userEvent.click(robber);
    expect(robber).toHaveAttribute('aria-current', 'step');
    expect(arrivals()).toHaveLength(0);
    canvasElement.dataset.motionContract = 'passed';
  },
};

const winningTurnEntries = [
  { id: 'earlier-roll', type: 'roll', actorId: '1', turn: 11, data: { dice: [2, 3] } },
  { id: 'earlier-end', type: 'turn:end', actorId: '1', turn: 11 },
  { id: 'knight', type: 'dev:play', actorId: '0', turn: 12, data: { cardType: 'knight' } },
  { id: 'last-roll', type: 'roll', actorId: '0', turn: 12, data: { dice: [6, 5] } },
  { id: 'last-trade', type: 'trade:maritime', actorId: '0', turn: 12, data: { give: { Sheep: 2 }, receive: { Wheat: 1 } } },
  { id: 'last-buy', type: 'dev:buy', actorId: '0', turn: 12, data: { cardType: 'victoryPoint' } },
  { id: 'imported-end', type: 'turn:end', actorId: '0', turn: 12 },
  { id: 'win', type: 'game:over', actorId: '0', turn: 13, data: { winnerId: '0' } },
  { id: 'trailing-end', type: 'turn:end', actorId: '0', turn: 13 },
];
function TurnLogFixture({ phone = false, entries = winningTurnEntries, initialActive = 'last-buy', boardTiles, seekIndexByKey }) {
  const [active, setActive] = useState(initialActive);
  return <div className="settlehex-game-screen select-none mx-auto p-ui-4" style={{ maxWidth: phone ? 390 : 480 }}>
    <GameLogPanel entries={entries} playerMap={playerMap} themeId="classic" boardTiles={boardTiles}
      activeEntryKey={active} onEntrySelect={setActive} seekIndexByKey={seekIndexByKey} rootClassName="w-full"
      panelClassName={frameClassName} />
    <p role="status" className="mt-ui-3 type-caption text-ink-secondary">Selected event: {active}</p>
  </div>;
}
const verifyTurnLog = async ({ canvasElement }) => {
  delete canvasElement.dataset.logContract;
  const screen = within(canvasElement);
  const headers = canvasElement.querySelectorAll('.game-log-turn');
  expect(headers).toHaveLength(2);
  headers.forEach((header) => expect(header.closest('[role="button"]')).toBeNull());
  expect(getComputedStyle(headers[0]).userSelect).toBe('none');
  const win = screen.getByRole('button', { name: /wins/ });
  const trade = screen.getByRole('button', { name: /traded/ });
  expect(getComputedStyle(trade).cursor).toBe('text');
  expect(getComputedStyle(trade).userSelect).toBe('text');
  // Simulate the click delivered at the end of a text-selection drag.
  const selection = canvasElement.ownerDocument.getSelection();
  const range = canvasElement.ownerDocument.createRange();
  range.selectNodeContents(trade);
  selection.removeAllRanges();
  selection.addRange(range);
  flushSync(() => {
    trade.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
  });
  expect(screen.getByRole('status')).toHaveTextContent('Selected event: last-buy');
  selection.removeAllRanges();
  await userEvent.click(trade);
  expect(screen.getByRole('status')).toHaveTextContent('Selected event: last-trade');
  win.focus();
  await userEvent.keyboard('{Enter}');
  expect(win).toHaveAttribute('aria-current', 'step');
  expect(screen.getByRole('status')).toHaveTextContent('Selected event: win');
  canvasElement.dataset.logContract = 'passed';
};
export const TurnLabelsAndCopyableReplay = { render: () => <TurnLogFixture />, play: verifyTurnLog };
export const TurnLabelsPhone = { render: () => <TurnLogFixture phone />, play: verifyTurnLog };

// Overflowing history exposes both the mid-scroll clipping edge and the final row.
export const LongTurnLog = {
  render: () => <TurnLogFixture initialActive={null} entries={[
    ...Array.from({ length: 10 }, (_, index) => {
      const actorId = String(index % 2);
      const turn = index + 1;
      return [
        { id: `history-roll-${turn}`, type: 'roll', actorId, turn, data: { dice: [2, 4] } },
        { id: `history-build-${turn}`, type: 'build:settlement', actorId, turn },
        { id: `history-end-${turn}`, type: 'turn:end', actorId, turn },
      ];
    }).flat(),
    ...winningTurnEntries,
  ]} />,
};

const placementTiles = [
  { type: 'Land', tile: { id: 1, resource: 'Wheat', number: 6, nodes: { N: 10, S: 11, E: 12 },
    edges: { NORTHEAST: [10, 11], EAST: [11, 12], SOUTHEAST: [12, 13] } } },
  { type: 'Land', tile: { id: 2, resource: 'Ore', number: 9, nodes: { N: 10, S: 11 } } },
  { type: 'Land', tile: { id: 3, resource: 'Desert', number: null, nodes: { N: 10 } } },
];
const placementEntries = [
  { id: 'setup-three', type: 'build:settlement', actorId: '0', turn: 1, data: { nodeId: 10, initialPlacement: true } },
  { id: 'setup-road-one', type: 'build:road', actorId: '0', turn: 1, data: { edgeId: '10,11', initialPlacement: true } },
  { id: 'setup-end-one', type: 'turn:end' },
  { id: 'setup-two', type: 'build:settlement', actorId: '1', turn: 2, data: { nodeId: 11, initialPlacement: true } },
  { id: 'setup-road-two', type: 'build:road', actorId: '1', turn: 2, data: { edgeId: '11,12', initialPlacement: true } },
  { id: 'setup-end-two', type: 'turn:end' },
  { id: 'setup-one', type: 'build:settlement', actorId: '1', turn: 3, data: { nodeId: 12, initialPlacement: true } },
  { id: 'setup-gain', type: 'resource:gain', actorId: '1', turn: 3, data: { resources: { Wheat: 1, Ore: 1, Sheep: 1 } } },
  { id: 'setup-road-three', type: 'build:road', actorId: '1', turn: 3, data: { edgeId: '12,13', initialPlacement: true } },
  { id: 'main-phase', type: 'phase:main' },
  { id: 'main-roll', type: 'roll', actorId: '0', turn: 4, data: { dice: [2, 4] } },
];
export const PlacementPhases = {
  render: () => <div className="settlehex-game-screen select-none mx-auto max-w-sm p-ui-4">
    <GameLogPanel entries={placementEntries} boardTiles={placementTiles} playerMap={playerMap} themeId="emoji"
      rootClassName="w-full" panelClassName="settlehex-ui-hud flex h-[38rem] flex-col overflow-hidden select-text" />
  </div>,
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement);
    expect(screen.getByText('Placement')).toBeVisible();
    expect(screen.getByText('Main game')).toBeVisible();
    expect(screen.getAllByRole('img', { name: /tile/ })).toHaveLength(6);
    expect(screen.getByRole('img', { name: 'Desert tile' })).toBeVisible();
    const roadAngles = Array.from(canvasElement.querySelectorAll('img[data-shape="road"]'),
      art => getComputedStyle(art).rotate);
    expect(roadAngles).toEqual(['30deg', '90deg', '150deg']);
    const resourceLabel = screen.getByText('Received', { exact: true });
    const roadLabel = screen.getAllByText('Placed a road', { exact: true }).at(-1);
    await canvasElement.ownerDocument.fonts.ready;
    const firstSettlement = screen.getAllByText('placed a settlement', { exact: true })[0];
    const placement = within(firstSettlement.closest('.settlehex-ui-log-text'));
    const nameX = placement.getByText('HarbourFox', { exact: true }).getBoundingClientRect().left;
    expect(resourceLabel.getBoundingClientRect().left).toBeCloseTo(nameX);
    expect(roadLabel.getBoundingClientRect().left).toBeCloseTo(nameX);
    const wrappedTiles = placement.getAllByRole('img', { name: /tile/ }).map(tile => tile.getBoundingClientRect());
    const on = placement.getByText('on', { exact: true }).getBoundingClientRect();
    expect(wrappedTiles[0].top).toBeGreaterThan(firstSettlement.getBoundingClientRect().top);
    const continuationX = on.top >= wrappedTiles[0].top && on.top < wrappedTiles[0].bottom ? on.left : wrappedTiles[0].left;
    expect(continuationX).toBeCloseTo(nameX);
    for (const tile of wrappedTiles) expect(tile.top).toBeCloseTo(wrappedTiles[0].top);
    for (const marker of canvasElement.querySelectorAll('.game-log-phase')) {
      expect(marker.closest('[role="button"]')).toBeNull();
      expect(getComputedStyle(marker).userSelect).toBe('none');
    }
    canvasElement.dataset.phaseContract = 'passed';
  },
};
const wrappingPlayers = {
  '0': { ...playerMap['0'], name: 'Ash' },
  '1': { ...playerMap['1'], name: 'Visitor 1' },
  '2': { name: 'MountainBuilder', color: 'green' },
};
const wrappingTiles = placementTiles.map((land, index) => index === 2
  ? { ...land, tile: { ...land.tile, resource: 'Wood', number: 5 } }
  : land);
const wrappingEntries = Object.keys(wrappingPlayers).flatMap((actorId, index) => {
  const turn = index + 1;
  return [
    { id: `settlement-${turn}`, type: 'build:settlement', actorId, turn, data: { nodeId: 10, initialPlacement: true } },
    { id: `gain-${turn}`, type: 'resource:gain', actorId, turn, data: { resources: { Wheat: 1, Ore: 1, Wood: 1 } } },
    { id: `road-${turn}`, type: 'build:road', actorId, turn, data: { edgeId: '10,11', initialPlacement: true } },
    { id: `end-${turn}`, type: 'turn:end', actorId, turn },
  ];
});

export const PlacementWrapping = {
  render: () => (
    <div className="settlehex-game-screen flex w-fit max-w-full flex-wrap items-start justify-center gap-ui-4 p-ui-4 mx-auto">
      {[220, 320, 384].map(width => (
        <section aria-label={`${width} px log`} className="max-w-full" key={width} style={{ width }}>
          <h2 className="mb-ui-2 text-center type-action-small text-ink-secondary">{width} px</h2>
          <GameLogPanel entries={wrappingEntries} boardTiles={wrappingTiles} playerMap={wrappingPlayers} themeId="emoji"
            rootClassName="w-full" panelClassName="settlehex-ui-hud flex h-[30rem] flex-col overflow-hidden select-text" />
        </section>
      ))}
    </div>
  ),
};

export const PlacementBeforeFirstMove = {
  render: () => stage(<GameLogPanel phase="placement" themeId="emoji" rootClassName="w-full" panelClassName={frameClassName} />),
};

function LiveTurnFixture() {
  const [entries, setEntries] = useState([{ id: 'first-roll', type: 'roll', actorId: '0', turn: 1, data: { dice: [1, 4] } }]);
  const [turn, setTurn] = useState(1);
  return stage(<>
    <div className="mb-ui-3 flex gap-ui-2">
      <Button disabled={turn !== 1} onClick={() => {
        setEntries(rows => [...rows, { id: 'end-first', type: 'turn:end', actorId: '0', turn: 1 }]);
        setTurn(2);
      }}>End turn</Button>
      <Button disabled={turn !== 2} onClick={() => setEntries(rows => [...rows, { id: 'second-roll', type: 'roll', actorId: '1', turn: 2, data: { dice: [3, 6] } }])}>Roll</Button>
    </div>
    <GameLogPanel entries={entries} phase="main" currentPlayerId={turn === 1 ? '0' : '1'} currentTurn={turn}
      playerMap={playerMap} themeId="emoji" rootClassName="w-full" panelClassName={frameClassName} />
  </>);
}
export const TurnBeforeRoll = {
  render: () => <LiveTurnFixture />,
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement);
    await userEvent.click(screen.getByRole('button', { name: 'End turn' }));
    expect(canvasElement.querySelectorAll('.game-log-turn')).toHaveLength(2);
    expect(canvasElement.querySelectorAll('.game-log-entry')).toHaveLength(1);
    expect(screen.getByText('MountainBuilder')).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Roll', exact: true }));
    expect(canvasElement.querySelectorAll('.game-log-turn')).toHaveLength(2);
    expect(canvasElement.querySelectorAll('.game-log-entry')).toHaveLength(2);
    canvasElement.dataset.turnContract = 'passed';
  },
};

function FollowTailFixture() {
  const [entries, setEntries] = useState(() => Array.from({ length: 25 }, (_, i) => ({
    id: `follow-${i}`, type: 'roll', actorId: '0', turn: 1, data: { dice: [1, 4] },
  })));
  return stage(<>
    <Button onClick={() => setEntries(rows => [...rows, ...[0, 1].map(actorId => ({
      id: `payout-${rows.length}-${actorId}`,
      type: 'resource:gain', actorId: String(actorId), turn: 1, data: { resources: { Wheat: 1 } },
    }))])}>Receive roll outcomes</Button>
    <GameLogPanel entries={entries} playerMap={playerMap} themeId="emoji" rootClassName="mt-ui-3 w-full" panelClassName={frameClassName} />
  </>);
}
export const ScrollBackToBottom = {
  render: () => <FollowTailFixture />,
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement);
    const viewport = canvasElement.querySelector('.game-log-scroll');
    const atBottom = () => viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop <= 2;
    await waitFor(() => expect(atBottom()).toBe(true));
    fireEvent.wheel(viewport, { deltaY: -500 });
    viewport.scrollTo({ top: 0, behavior: 'instant' });
    fireEvent.scroll(viewport);
    fireEvent.click(screen.getByRole('button', { name: 'Receive roll outcomes' }));
    await waitFor(() => expect(canvasElement.querySelectorAll('.game-log-entry')).toHaveLength(27));
    expect(viewport.scrollTop).toBe(0);
    await userEvent.hover(viewport);
    viewport.scrollTo({ top: viewport.scrollHeight, behavior: 'instant' });
    fireEvent.scroll(viewport);
    fireEvent.click(screen.getByRole('button', { name: 'Receive roll outcomes' }));
    await waitFor(() => expect(canvasElement.querySelectorAll('.game-log-entry')).toHaveLength(29));
    expect(viewport.querySelectorAll('[data-feed-arrival="true"]')).toHaveLength(2);
    await waitFor(() => expect(atBottom()).toBe(true));
    canvasElement.dataset.scrollContract = 'passed';
  },
};

export const CleanLogCopy = {
  render: () => stage(<GameLogPanel entries={[
    placementEntries[0], { id: 'main', type: 'phase:main' },
    { id: 'copy-roll', type: 'roll', actorId: '0', data: { dice: [1, 4] } },
    { id: 'copy-resource', type: 'resource:gain', actorId: '1', data: { resources: { Brick: 1 } } },
  ]} boardTiles={placementTiles} playerMap={playerMap} themeId="emoji" rootClassName="w-full" panelClassName={frameClassName} />),
  play: async ({ canvasElement }) => {
    const rows = canvasElement.querySelectorAll('.game-log-entry');
    const selection = canvasElement.ownerDocument.getSelection();
    const range = canvasElement.ownerDocument.createRange();
    const copy = () => {
      selection.removeAllRanges();
      selection.addRange(range);
      const clipboardData = new DataTransfer();
      const event = new ClipboardEvent('copy', { bubbles: true, cancelable: true, clipboardData });
      rows[0].dispatchEvent(event);
      expect(clipboardData.getData('text/html')).toBe('');
      return clipboardData.getData('text/plain');
    };
    range.setStartBefore(rows[0]);
    range.setEndAfter(rows[2]);
    expect(copy()).toBe('HarbourFox placed a settlement on 6wheat 9ore desert\nHarbourFox rolled 5 (1)(4)\nMountainBuilder got brick');
    // Preserve partial text selection and turn a selected pip into its hex label.
    const name = rows[0].querySelector('[style]').firstChild;
    range.setStart(name, 0);
    range.setEnd(name, 7);
    expect(copy()).toBe('Harbour');
    const pip = rows[0].querySelector('[role="img"] .settlehex-ui-log-tile-number').firstChild;
    range.setStart(pip, 0);
    range.setEnd(pip, 1);
    expect(copy()).toBe('6wheat');
    selection.removeAllRanges();
    canvasElement.dataset.copyContract = 'passed';
  },
};

// Beats: an event's consequences sit under it, in engine order, in one group.
const mainEntry = (id, type, actorId, turn, data, extra = {}) => ({ id, type, actorId, turn, phase: 'main', data, ...extra });
const busyEntries = [
  mainEntry('t5-roll', 'roll', '0', 5, { dice: [2, 3] }),
  mainEntry('t5-gain', 'resource:gain', '0', 5, { resources: { Wood: 1 } }),
  mainEntry('t5-end', 'turn:end', '0', 5),
  mainEntry('seven', 'roll', '1', 21, { dice: [3, 4] }),
  mainEntry('discard-fox', 'discard', '0', 21, { resources: { Wheat: 2, Ore: 2 } }, { forced: true }),
  mainEntry('robber', 'robber:move', '1', 21, { tileResource: 'Wheat', tileNumber: 6 }),
  mainEntry('steal', 'robber:steal', '1', 21, { victimId: '0', resource: 'Ore' }),
  mainEntry('trade', 'trade:maritime', '1', 21, { give: { Brick: 2 }, receive: { Wood: 1 } }),
  mainEntry('road', 'build:road', '1', 21, {}),
  mainEntry('longest', 'award:longestRoad', '1', 21, { previousOwnerId: '0' }),
  mainEntry('talk', 'table:talk', '1', 21, { text: 'That road was a long time coming.' }),
  mainEntry('t21-end', 'turn:end', '1', 21),
  mainEntry('knight', 'dev:play', '0', 22, { cardType: 'knight' }),
  mainEntry('army', 'award:largestArmy', '0', 22, {}),
  mainEntry('knight-robber', 'robber:move', '0', 22, { tileResource: 'Ore', tileNumber: 9 }),
  mainEntry('knight-steal', 'robber:steal', '0', 22, { victimId: '1', resource: 'Brick' }),
  mainEntry('roll-8', 'roll', '0', 22, { dice: [6, 2] }),
  mainEntry('gain-fox', 'resource:gain', '0', 22, { resources: { Wheat: 2 } }),
  mainEntry('gain-bear', 'resource:gain', '1', 22, { resources: { Wheat: 1, Ore: 1 } }),
  mainEntry('city', 'build:city', '0', 22, { nodeId: 10 }),
  mainEntry('buy', 'dev:buy', '0', 22, { cardType: 'victoryPoint' }),
  mainEntry('t22-end', 'turn:end', '0', 22),
  mainEntry('auto-roll', 'roll', '1', 23, { dice: [1, 2] }, { forced: true }),
  mainEntry('auto-end', 'turn:end', '1', 23, undefined, { forced: true }),
  mainEntry('roll-11', 'roll', '0', 24, { dice: [5, 6] }),
  mainEntry('gain-11', 'resource:gain', '0', 24, { resources: { Sheep: 1 } }),
];
const beatOf = (canvasElement, text) => [...canvasElement.querySelectorAll('.settlehex-ui-log-beat')]
  .find((beat) => beat.textContent.includes(text));

export const BeatsLiveTurn = {
  render: () => stage(<GameLogPanel entries={busyEntries} boardTiles={placementTiles} playerMap={playerMap} themeId="classic"
    phase="main" currentPlayerId="0" currentTurn={24} rootClassName="w-full"
    panelClassName="settlehex-ui-hud flex h-[38rem] min-h-0 flex-col overflow-hidden select-text" />),
  play: async ({ canvasElement }) => {
    const lines = (text) => beatOf(canvasElement, text).querySelectorAll('.game-log-entry');
    expect(lines('rolled 8')).toHaveLength(3);
    expect(beatOf(canvasElement, 'rolled 8').querySelectorAll('.settlehex-ui-log-line-nested')).toHaveLength(2);
    expect(lines('Knight')).toHaveLength(4);
    expect(beatOf(canvasElement, 'Knight')).toHaveTextContent(/Moved the robber/);
    expect(lines('rolled 7')).toHaveLength(2);
    expect(lines('moved the robber')).toHaveLength(2);
    expect(lines('built a road')).toHaveLength(2);
    // Table talk follows the beat it interrupted instead of splitting it.
    expect(beatOf(canvasElement, 'built a road').nextElementSibling ?? beatOf(canvasElement, 'built a road').parentElement.nextElementSibling)
      .toHaveTextContent(/long time coming/);
    expect(within(canvasElement).getByText('timed out')).toBeVisible();
    expect(within(canvasElement).getAllByRole('img', { name: /tile/ })).toHaveLength(3 + 2);
    canvasElement.dataset.beatsContract = 'passed';
  },
};

const verifyBeatsReplay = async ({ canvasElement }) => {
  const screen = within(canvasElement);
  const knight = beatOf(canvasElement, 'Knight');
  expect(knight).toHaveAttribute('data-current', 'true');
  expect(screen.getByRole('button', { name: /Stole.*MountainBuilder/ })).toHaveAttribute('aria-current', 'step');
  const roll = screen.getByRole('button', { name: /rolled.*MountainBuilder\s*got/ });
  expect(roll.querySelectorAll('.game-log-entry')).toHaveLength(3);
  await userEvent.click(within(roll).getByText('MountainBuilder'));
  expect(screen.getByRole('status')).toHaveTextContent('Selected event: roll-8');
  expect(roll).toHaveAttribute('aria-current', 'step');
  expect(knight).not.toHaveAttribute('data-current');
  const city = screen.getByRole('button', { name: /built a city/ });
  city.focus();
  await userEvent.keyboard('{Enter}');
  expect(screen.getByRole('status')).toHaveTextContent('Selected event: city');
  canvasElement.dataset.replayContract = 'passed';
};
export const BeatsReplay = {
  render: () => <TurnLogFixture entries={busyEntries} boardTiles={placementTiles} initialActive="knight-steal"
    seekIndexByKey={{ 'roll-8': 14, 'gain-fox': 14, 'gain-bear': 14 }} />,
  play: verifyBeatsReplay,
};
export const BeatsReplayPhone = {
  render: () => <TurnLogFixture phone entries={busyEntries} boardTiles={placementTiles} initialActive="knight-steal"
    seekIndexByKey={{ 'roll-8': 14, 'gain-fox': 14, 'gain-bear': 14 }} />,
  play: verifyBeatsReplay,
};

export const ResignationResult = {
  render: () => <TurnLogFixture initialActive={null} entries={[
    mainEntry('last-roll', 'roll', '1', 40, { dice: [4, 5] }),
    mainEntry('last-gain', 'resource:gain', '1', 40, { resources: { Ore: 2 } }),
    mainEntry('last-end', 'turn:end', '1', 40),
    { id: 'resign', type: 'server:resign', actorId: 'system', data: { playerId: '1', winnerId: '0' } },
    { id: 'over', type: 'game:over', actorId: '0', data: { winnerId: '0', reason: 'Resignation' } },
  ]} />,
  play: async ({ canvasElement }) => {
    const win = within(canvasElement).getByRole('button', { name: /HarbourFox\s*wins/ });
    expect(win).toHaveTextContent('MountainBuilder resigned');
    expect(canvasElement.querySelectorAll('.game-log-entry')).toHaveLength(3);
    canvasElement.dataset.resultContract = 'passed';
  },
};
