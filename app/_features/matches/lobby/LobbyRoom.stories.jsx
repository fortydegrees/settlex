import { fn } from "@storybook/test";
import { LobbyBrowser } from "./LobbyBrowser";
import { LobbyRoom } from "./LobbyRoom";

const host = { id: "0", occupied: true, isHost: true, name: "HarbourFox", accountId: "a1", avatar: { emoji: "🦊", color: "orange" } };
const guest = { id: "1", occupied: true, isHost: false, name: "Grace_H", accountId: "a2", avatar: { emoji: "😀", color: "royal" } };
const openSeat = { id: "1", occupied: false, isHost: false, name: null, accountId: null, avatar: null };
const lobby = (overrides) => ({
  matchID: "CvxJYGyayu-",
  visibility: "private",
  boardSourceId: "duel-fair-official-v1",
  hostSeatId: "0",
  status: "open",
  seats: [host, openSeat],
  openSeatIds: ["1"],
  ...overrides,
});
const callbacks = {
  onJoin: fn((event) => event?.preventDefault?.()),
  onStart: fn(),
  onLeave: fn(),
  onBack: fn(),
  onBrowse: fn(),
  onPlayerNameChange: fn(),
};

const meta = {
  title: "Composed Surfaces/Lobby & Matchmaking/Lobby Room",
  component: LobbyRoom,
  parameters: { layout: "fullscreen" },
  args: { matchID: "CvxJYGyayu-", pending: {}, playerName: "", ...callbacks },
};
export default meta;

export const HostWaiting = { args: { view: "host", seatedPlayerID: "0", lobbyState: lobby() } };
export const HostReadyToStart = {
  args: { view: "host", seatedPlayerID: "0", lobbyState: lobby({ status: "full", seats: [host, guest], openSeatIds: [] }) },
};
export const GuestWaitingForHost = {
  args: { view: "guest", seatedPlayerID: "1", lobbyState: lobby({ status: "full", seats: [host, guest], openSeatIds: [] }) },
};
export const InvitedVisitor = { args: { view: "visitor", lobbyState: lobby() } };
export const SignedInVisitorPublic = {
  args: { view: "visitor", playerName: "Linus_T", playerNameReadOnly: true, lobbyState: lobby({ visibility: "public", boardSourceId: "duel-fair-freeform-v1" }) },
};
export const Closed = { args: { view: "closed", lobbyState: lobby({ status: "closed" }) } };
export const StartFailed = {
  args: {
    view: "host",
    seatedPlayerID: "0",
    error: "Every seat must be filled before the game starts.",
    lobbyState: lobby({ status: "full", seats: [host, guest], openSeatIds: [] }),
  },
};

const browserArgs = {
  account: { id: "a1", currentUsername: "HarbourFox" },
  username: "",
  isPrivate: false,
  boardSourceId: "duel-fair-official-v1",
  createPending: false,
  listsLoaded: true,
  error: "",
  onUsernameChange: fn(),
  onPrivateChange: fn(),
  onBoardChange: fn(),
  onCreate: fn((event) => event?.preventDefault?.()),
  onOpenLobby: fn(),
};

export const Browser = {
  render: () => (
    <LobbyBrowser
      {...browserArgs}
      lists={{
        open: [{ matchID: "o1", boardSourceId: "duel-fair-freeform-v1", seats: [host, openSeat], openSeatCount: 1 }],
        live: [{ matchID: "l1", boardSourceId: "duel-fair-official-v1", seats: [{ ...host, id: "0" }, guest], openSeatCount: 0 }],
      }}
    />
  ),
};
export const BrowserEmpty = { render: () => <LobbyBrowser {...browserArgs} account={null} lists={{ open: [], live: [] }} /> };
