import { useState } from "react";
import { expect, fn, userEvent, within } from "@storybook/test";
import { OpenMatchRoom } from "./OpenMatchRoom";

const openMatch = {
  matchID: "open-room-42",
  gameName: "catan",
  players: [
    {
      id: 0,
      name: "HarbourFox",
      data: { participantType: "human", color: "orange" },
    },
    { id: 1, name: "" },
    { id: 2, name: "" },
    { id: 3, name: "" },
  ],
};

const callbacks = {
  onJoin: fn((event) => event.preventDefault()),
  onRefresh: fn(),
  onSeatChange: fn(),
  onSpectate: fn(),
};

function OpenMatchRoomHarness(args) {
  const [playerID, setPlayerID] = useState(args.playerID);

  return (
    <OpenMatchRoom
      {...args}
      playerID={playerID}
      onSeatChange={(nextPlayerID) => {
        setPlayerID(nextPlayerID);
        args.onSeatChange(nextPlayerID);
      }}
    />
  );
}

const meta = {
  title: "Composed Surfaces/Lobby & Matchmaking/Open Match Room",
  component: OpenMatchRoom,
  parameters: { layout: "fullscreen" },
  render: (args) => <OpenMatchRoomHarness {...args} />,
  args: {
    matchID: openMatch.matchID,
    gameServer: "https://game.settlehex.test",
    match: openMatch,
    openSeats: openMatch.players.slice(1),
    hasTakenSeats: true,
    profile: { status: "ready", name: "BoldTraderYM" },
    playerID: "1",
    isLoadingMatch: false,
    joinPending: false,
    error: "",
    ...callbacks,
  },
  argTypes: {
    match: { control: false },
    openSeats: { control: false },
    hasTakenSeats: { control: false },
    profile: { control: false },
    playerID: { control: false },
    isLoadingMatch: { control: false },
    joinPending: { control: false },
    error: { control: false },
  },
};

export default meta;

export const OpenSeats = {
  play: async ({ canvasElement, args }) => {
    const screen = within(canvasElement);
    args.onSeatChange.mockClear();
    args.onJoin.mockClear();
    expect(screen.getByText("Joining as BoldTraderYM")).toBeVisible();
    await userEvent.selectOptions(
      screen.getByRole("combobox", { name: "Seat" }),
      "2"
    );
    await userEvent.click(screen.getByRole("button", { name: "Join & Play" }));
    expect(args.onSeatChange).toHaveBeenCalledWith("2");
    expect(args.onJoin).toHaveBeenCalledOnce();
  },
};

export const ProfilePending = {
  args: { profile: { status: "pending" } },
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement);
    expect(screen.getByText("Checking your profile…")).toBeVisible();
    expect(screen.getByRole("button", { name: "Join & Play" })).toBeEnabled();
  },
};

export const ProfileUnavailable = {
  args: { profile: { status: "unavailable" } },
};

export const Guest = {
  args: { profile: { status: "ready", name: "" } },
};

export const Loading = {
  args: {
    profile: { status: "pending" },
    match: null,
    openSeats: [],
    hasTakenSeats: false,
    playerID: "",
    isLoadingMatch: true,
  },
};

export const LongNamesAndServer = {
  args: {
    matchID: "room-with-a-long-generated-identifier",
    gameServer: "https://game.settlehex.test/a-long-deployment-server-path",
    match: {
      ...openMatch,
      players: [
        { ...openMatch.players[0], name: "TheLongestHarbourTraderName28" },
        ...openMatch.players.slice(1),
      ],
    },
  },
};

export const JoinPending = {
  args: {
    joinPending: true,
  },
};

export const JoinError = {
  args: {
    error: "That seat was just taken. Refresh and choose another.",
  },
};

export const NoOpenSeats = {
  args: {
    openSeats: [],
    playerID: "",
    match: { ...openMatch, players: openMatch.players.map((seat, index) => ({ ...seat, name: `Trader ${index + 1}` })) },
  },
};
