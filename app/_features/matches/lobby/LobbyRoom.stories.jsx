import { useState } from "react";
import { expect, fn, userEvent, waitFor, within } from "@storybook/test";
import { applyLobbySettingsPatch, resolveLobbyPreset } from "../../../../lib/shared/lobbySettings.js";
import { presentLobby } from "../../../../lib/shared/lobbyState.js";
import { Button } from "../../../ui/Button";
import { LobbyBrowser } from "./LobbyBrowser";
import { LobbyRoom } from "./LobbyRoom";
import { describeLobbyFailure } from "./lobbyRequests";
import { ChatMuteContext, useChatMutes } from "../../game/feed/PlayerChatMenu";

// Stories build lobbies with the same presenter the API uses, so their data
// can't drift from what the room really receives.
const now = new Date("2026-12-03T12:00:00Z");
const hostSeat = { accountId: "a1", seatKey: "host-visit", name: "HarbourFox", emoji: "🦊", color: "orange", joinedAt: now, seenAt: now, ready: false };
const guestSeat = { accountId: "a2", seatKey: "guest-visit", name: "Grace_H", emoji: "😀", color: "royal", joinedAt: now, seenAt: now, ready: false };

const lobby = ({ viewer = "a1", seats = [hostSeat], settings = resolveLobbyPreset("duel"), ...record } = {}) =>
  presentLobby(
    {
      id: "kyPtEZ76CJR_",
      visibility: "private",
      status: "open",
      closedReason: null,
      hostAccountId: "a1",
      seatCount: 2,
      settings,
      gameMatchID: null,
      seats,
      ...record,
    },
    { viewerAccountId: viewer, now, chatKeyFor: id => `chat-${id}` }
  );

const custom = applyLobbySettingsPatch(resolveLobbyPreset("duel"), { victoryPoints: 12, timer: "fast", firstPlayer: "host" });

const callbacks = {
  onSendMessage: fn(),
  onJoin: fn(),
  onStart: fn(),
  onConfigure: fn(),
  onUpdateSeat: fn(),
  onRemove: fn(),
  onLeave: fn(),
  onBack: fn(),
  onBrowse: fn(),
};

const meta = {
  title: "Composed Surfaces/Lobby & Matchmaking/Lobby Room",
  component: LobbyRoom,
  parameters: { layout: "fullscreen" },
  args: { pending: {}, ...callbacks },
};
export default meta;

export const HostWaiting = { args: { lobby: lobby() } };
export const ChatRetry = {
  args: {
    lobby: lobby(),
    onSendMessage: async ({ requestId, retryAfter }) => {
      await new Promise(resolve => setTimeout(resolve, 550));
      if (retryAfter === undefined) throw new Error("Message not confirmed");
      return { id: requestId };
    },
  },
};
export const HostLeave = {
  args: { lobby: lobby(), onLeave: fn(), onBack: fn() },
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Leave lobby" }));
    expect(args.onLeave).toHaveBeenCalledTimes(1);
    expect(args.onBack).not.toHaveBeenCalled();
  },
};
export const HostRemoveAgain = {
  args: { lobby: lobby({ seats: [hostSeat, guestSeat], kicks: { a2: { count: 1, outside: false } } }), onRemove: fn() },
  play: async ({ canvasElement, args }) => {
    const screen = within(canvasElement.ownerDocument.body);
    await userEvent.click(screen.getByRole("button", { name: "Player options for Grace_H" }));
    const profile = await screen.findByRole("link", { name: /View profile for Grace_H/ });
    expect(profile).toHaveAttribute("href", "/u/Grace_H");
    expect(profile).toHaveAttribute("target", "_blank");
    await userEvent.click(await screen.findByRole("button", { name: "Remove from lobby" }));
    const dialog = within(await screen.findByRole("alertdialog", { name: "Remove Grace_H?" }));
    await waitFor(() => expect(dialog.getByRole("button", { name: "Cancel" })).toHaveFocus());
    expect(args.onRemove).not.toHaveBeenCalled();
  },
};
function SeatedChatExample(args) {
  const chat = useChatMutes("story:seated-chat");
  const [messages, setMessages] = useState(args.lobby.messages);
  const send = ({ text, requestId }) => {
    setMessages((rows) => [...rows, { id: requestId, requestId, isYou: true, name: hostSeat.name, color: hostSeat.color, emoji: hostSeat.emoji, text }]);
    return { id: requestId };
  };
  return <ChatMuteContext.Provider value={chat}>
    <LobbyRoom {...args} lobby={{ ...args.lobby, messages }} onSendMessage={send} />
  </ChatMuteContext.Provider>;
}

export const SeatedChat = {
  args: { lobby: lobby({
    seats: [hostSeat, guestSeat],
    messages: [
      { id: "joined", kind: "activity", event: "join", text: `${guestSeat.name} joined the lobby.` },
      { id: "rules", kind: "activity", event: "timer", text: `${hostSeat.name} changed turn timer to Fast.` },
      { id: "guest-1", authorId: guestSeat.accountId, name: guestSeat.name, color: guestSeat.color, emoji: guestSeat.emoji, text: "Shall we play to 12?" },
    ],
  }) },
  render: SeatedChatExample,
};
export const SpectatorChat = {
  args: { lobby: lobby({
    seats: [hostSeat, guestSeat],
    kicks: { a3: { spectatorKey: "visitor", name: "Quinn", count: 1 } },
    messages: [
      { id: "first", authorId: "a3", name: "Quinn", text: "Can I watch?", color: "green" },
      { id: "second", authorId: "a3", name: "Quinn", text: "Good luck!", color: "green" },
    ],
  }) },
  render: SeatedChatExample,
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement.ownerDocument.body);
    const options = () => screen.getAllByRole("button", { name: /^Player options for Quinn/ });
    await userEvent.click(options()[1]);
    await userEvent.click(await screen.findByRole("button", { name: "Mute player" }));
    expect(screen.queryByText(/Can I watch/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Good luck!/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove Quinn from lobby" })).toBeEnabled();
    await userEvent.click(options()[0]);
    expect(await screen.findByRole("link", { name: /View profile for Quinn/ })).toHaveAttribute("href", "/u/Quinn");
    await userEvent.click(await screen.findByRole("button", { name: "Unmute player" }));
    expect(screen.getByText(/Can I watch/)).toBeVisible();
    canvasElement.dataset.spectatorChat = "passed";
  },
};
export const HostWaitingPublic = { args: { lobby: lobby({ visibility: "public" }) } };
// The host taps a rule tile to change it; each choice explains itself there.
export const HostChangingDice = {
  args: { lobby: lobby({ visibility: "public" }) },
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: /^Dice: Balanced/ }));
    const body = within(canvasElement.ownerDocument.body);
    const choices = await body.findByRole("group", { name: "Dice" });
    await waitFor(() => expect(within(choices).getAllByRole("button")).toHaveLength(2));
  },
};
export const HostCustomRules = { args: { lobby: lobby({ settings: custom, seats: [hostSeat, guestSeat] }) } };
// The host pressed Start before the guest was ready. The server adds room activity.
export const HostWaitingForReady = {
  args: {
    lobby: lobby({
      seats: [hostSeat, guestSeat],
      messages: [
        { id: "joined", kind: "activity", event: "join", text: `${guestSeat.name} joined the lobby.` },
        { id: "waiting", kind: "activity", event: "waiting", text: `Waiting for ${guestSeat.name} to be ready.` },
      ],
    }),
  },
};
export const HostReadyToStart = { args: { lobby: lobby({ seats: [hostSeat, { ...guestSeat, ready: true }] }) } };
export const GuestNotReady = { args: { lobby: lobby({ viewer: "a2", seats: [hostSeat, guestSeat] }) } };
export const GuestInspectingUnavailableColour = {
  args: { lobby: lobby({ viewer: "a2", seats: [{ ...hostSeat, color: "maroon" }, guestSeat] }) },
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(body.getByRole("button", { name: "Your colour: Royal. Change" }));
    const red = body.getByRole("button", { name: "Choose red player color" });
    body.getByRole("button", { name: "Choose sky player color" }).focus();
    await userEvent.tab({ shift: true });
    await expect(await body.findByRole("tooltip")).toHaveTextContent("Too similar to HarbourFox’s colour");
    await userEvent.keyboard("{Enter}");
    await expect(red).toHaveAttribute("aria-pressed", "false");
    await expect(body.getByRole("button", { name: "Choose royal player color" })).toHaveAttribute("aria-pressed", "true");
  },
};
export const GuestReady = { args: { lobby: lobby({ viewer: "a2", seats: [hostSeat, { ...guestSeat, ready: true }] }) } };
// The host pressed Start and the game server is creating the match.
export const GuestWhileStarting = { args: { lobby: lobby({ viewer: "a2", seats: [hostSeat, { ...guestSeat, ready: true }], startingAt: now }) } };
export const GuestBecameHost = {
  args: {
    notice: "You’re now the host.",
    lobby: lobby({ viewer: "a2", hostAccountId: "a2", seats: [guestSeat], visibility: "public" }),
  },
};
export const InvitedVisitor = {
  args: { lobby: lobby({ viewer: null }), onLeave: fn(), onBack: fn() },
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Back to lobbies" }));
    expect(args.onBack).toHaveBeenCalledTimes(1);
    expect(args.onLeave).not.toHaveBeenCalled();
  },
};
export const SignedInVisitorPublic = {
  args: {
    lobby: lobby({ viewer: null, visibility: "public", settings: resolveLobbyPreset("standard") }),
  },
};
export const VisitorFull = { args: { lobby: lobby({ viewer: null, visibility: "public", seats: [hostSeat, guestSeat] }) } };
export const Closed = { args: { lobby: lobby({ viewer: "a2", status: "closed", closedReason: "host-closed", seats: [hostSeat, guestSeat] }) } };
function StartFailurePreview({ error, ...args }) {
  const [shown, setShown] = useState(true);
  return <LobbyRoom {...args} error={shown ? error : ""} onDismissError={() => setShown(false)}
    onStart={() => setShown(true)} />;
}

export const StartFailed = {
  render: args => <StartFailurePreview {...args} />,
  args: {
    error: describeLobbyFailure(new TypeError("Failed to fetch")),
    lobby: lobby({ seats: [hostSeat, { ...guestSeat, ready: true }] }),
  },
  play: async ({ canvasElement, args }) => {
    const screen = within(canvasElement);
    const message = await screen.findByRole("alert");
    expect(message).toHaveTextContent(args.error);
    expect(message.closest("[data-settlehex-status-slot]")).not.toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
    await userEvent.click(screen.getByRole("button", { name: "Start game" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(args.error);
  },
};

const browserArgs = {
  listsLoaded: true,
  createPending: false,
  onCreate: fn(),
  onRetry: fn(),
  onOpenLobby: fn(),
};

const listed = (overrides) => ({
  id: "o1",
  lobbyUrl: "/lobby/o1",
  hostName: "HarbourFox",
  players: [{ name: "HarbourFox", emoji: "🦊", color: "orange" }],
  seatCount: 2,
  settings: resolveLobbyPreset("duel"),
  preset: "duel",
  basePreset: "duel",
  gameMatchID: null,
  ...overrides,
});

export const Browser = {
  render: () => (
    <LobbyBrowser
      {...browserArgs}
      lists={{
        mine: [listed()],
        open: [listed({ id: "o2", lobbyUrl: "/lobby/o2", hostName: "Linus_T", players: [{ name: "Linus_T", emoji: "🐢", color: "green" }], settings: custom, preset: "custom" })],
        live: [listed({
          id: "l1",
          players: [{ name: "HarbourFox", emoji: "🦊", color: "orange" }, { name: "Grace_H", emoji: "😀", color: "royal" }],
          settings: resolveLobbyPreset("standard"),
          preset: "standard",
          basePreset: "standard",
          gameMatchID: "hSWPLf2nrH4",
        })],
      }}
    />
  ),
};
function UpdatingDirectory() {
  const [visible, setVisible] = useState(true);
  return <>
    <Button onClick={() => setVisible((shown) => !shown)}>Toggle public lobby</Button>
    <LobbyBrowser {...browserArgs} lists={{ open: visible ? [listed()] : [], live: [] }} />
  </>;
}

export const BrowserLiveUpdates = {
  render: () => <UpdatingDirectory />,
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement);
    const toggle = screen.getByRole("button", { name: "Toggle public lobby" });
    const join = screen.getByRole("link", { name: /Join HarbourFox/ });
    await userEvent.click(toggle);
    await waitFor(() => expect(join).not.toBeInTheDocument());
    await userEvent.click(toggle);
    await expect(await screen.findByRole("link", { name: /Join HarbourFox/ })).toBeVisible();
  },
};
export const BrowserEmpty = { render: () => <LobbyBrowser {...browserArgs} lists={{ open: [], live: [] }} /> };
export const BrowserRemoved = {
  args: { onDismissNotice: fn() },
  render: ({ onDismissNotice }) => <LobbyBrowser {...browserArgs} lists={{ open: [listed()], live: [] }}
    removalNotice="kicked" onDismissNotice={onDismissNotice} />,
  play: async ({ canvasElement, args }) => {
    const screen = within(canvasElement);
    expect(screen.getByRole("status")).toHaveTextContent(/removed/i);
    expect(screen.getByRole("link", { name: /Join HarbourFox/ })).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(args.onDismissNotice).toHaveBeenCalledOnce();
  },
};
export const BrowserBlocked = {
  render: () => <LobbyBrowser {...browserArgs} lists={{ open: [], live: [] }} removalNotice="final-kick" onDismissNotice={fn()} />,
};
export const CreationFailed = {
  args: { onCreate: fn() },
  render: ({ onCreate }) => (
    <LobbyBrowser {...browserArgs} lists={{ open: [listed()], live: [] }} createError="Couldn’t open your lobby."
      onCreate={onCreate} onDismissError={fn()} />
  ),
  play: async ({ canvasElement, args }) => {
    const screen = within(canvasElement);
    expect(screen.getByRole("alert")).toHaveTextContent("Couldn’t open your lobby");
    expect(screen.getByRole("link", { name: /Join HarbourFox/ })).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(args.onCreate).toHaveBeenCalledOnce();
  },
};
export const BrowserLoading = { render: () => <LobbyBrowser {...browserArgs} listsLoaded={false} lists={{ open: [], live: [] }} /> };
export const BrowserFailed = {
  render: () => <LobbyBrowser {...browserArgs} listsLoaded={false} listError="Failed to load lobbies." lists={{ open: [], live: [] }} />,
};
