import { expect, fn, userEvent, waitFor, within } from "@storybook/test";
import { applyLobbySettingsPatch, resolveLobbyPreset } from "../../../../lib/shared/lobbySettings.js";
import { presentLobby } from "../../../../lib/shared/lobbyState.js";
import { LobbyBrowser } from "./LobbyBrowser";
import { LobbyRoom } from "./LobbyRoom";

// Stories build lobbies with the same presenter the API uses, so their data
// can't drift from what the room really receives.
const now = new Date("2026-12-03T12:00:00Z");
const hostSeat = { accountId: "a1", name: "HarbourFox", emoji: "🦊", color: "orange", joinedAt: now, seenAt: now, ready: false };
const guestSeat = { accountId: "a2", name: "Grace_H", emoji: "😀", color: "royal", joinedAt: now, seenAt: now, ready: false };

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
    { viewerAccountId: viewer, now }
  );

const custom = applyLobbySettingsPatch(resolveLobbyPreset("duel"), { victoryPoints: 12, timer: "fast", firstPlayer: "host" });

const callbacks = {
  onJoin: fn((event) => event?.preventDefault?.()),
  onStart: fn(),
  onConfigure: fn(),
  onUpdateSeat: fn(),
  onClose: fn(),
  onLeave: fn(),
  onBack: fn(),
  onBrowse: fn(),
  onPlayerNameChange: fn(),
};

const meta = {
  title: "Composed Surfaces/Lobby & Matchmaking/Lobby Room",
  component: LobbyRoom,
  parameters: { layout: "fullscreen" },
  args: { pending: {}, playerName: "", ...callbacks },
};
export default meta;

export const HostWaiting = { args: { lobby: lobby() } };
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
export const HostWaitingForReady = { args: { lobby: lobby({ seats: [hostSeat, guestSeat] }) } };
export const HostReadyToStart = { args: { lobby: lobby({ seats: [hostSeat, { ...guestSeat, ready: true }] }) } };
export const GuestNotReady = { args: { lobby: lobby({ viewer: "a2", seats: [hostSeat, guestSeat] }) } };
export const GuestReady = { args: { lobby: lobby({ viewer: "a2", seats: [hostSeat, { ...guestSeat, ready: true }] }) } };
// The host pressed Start and the game server is creating the match.
export const GuestWhileStarting = { args: { lobby: lobby({ viewer: "a2", seats: [hostSeat, { ...guestSeat, ready: true }], startingAt: now }) } };
export const GuestBecameHost = {
  args: {
    notice: "The host left. You're the host now.",
    lobby: lobby({ viewer: "a2", hostAccountId: "a2", seats: [guestSeat], visibility: "public" }),
  },
};
export const InvitedVisitor = { args: { lobby: lobby({ viewer: null }) } };
export const SignedInVisitorPublic = {
  args: {
    playerName: "Linus_T",
    playerNameReadOnly: true,
    lobby: lobby({ viewer: null, visibility: "public", settings: resolveLobbyPreset("standard") }),
  },
};
export const VisitorFull = { args: { lobby: lobby({ viewer: null, visibility: "public", seats: [hostSeat, guestSeat] }) } };
export const Closed = { args: { lobby: lobby({ viewer: "a2", status: "closed", closedReason: "host-closed", seats: [hostSeat, guestSeat] }) } };
export const StartFailed = {
  args: {
    error: "Everyone must be ready to start.",
    lobby: lobby({ seats: [hostSeat, guestSeat] }),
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
        open: [listed(), listed({ id: "o2", hostName: "Linus_T", players: [{ name: "Linus_T", emoji: "🐢", color: "green" }], settings: custom, preset: "custom" })],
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
export const BrowserEmpty = { render: () => <LobbyBrowser {...browserArgs} lists={{ open: [], live: [] }} /> };
export const BrowserLoading = { render: () => <LobbyBrowser {...browserArgs} listsLoaded={false} lists={{ open: [], live: [] }} /> };
export const BrowserFailed = {
  render: () => <LobbyBrowser {...browserArgs} listsLoaded={false} listError="Failed to load lobbies." lists={{ open: [], live: [] }} />,
};
