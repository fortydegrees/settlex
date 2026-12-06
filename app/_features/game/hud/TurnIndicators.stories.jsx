import React from "react";
import { buildTopology, createEmptyState, ResourceType } from "@settlehex/game-core";
import { expect, fn, within } from "@storybook/test";
import { SETTLEHEX_TABLE_BACKGROUND } from "../../theme/backgrounds";
import { MobilePlayerCockpit } from "./MobilePlayerCockpit";
import { OpponentPlayerBox } from "./OpponentPlayerBox";

// Whose turn it is, on the seats themselves: a ring in the player's colour for
// the turn owner, an amber ring for a player who must act on someone else's
// turn (a discard after their 7), and a quieter seat for whoever is waiting.

const R = ResourceType;
const hand = [R.WOOD, R.WOOD, R.BRICK, R.SHEEP, R.WHEAT, R.WHEAT, R.ORE];

function fixture({ currentPlayer = "1", stage = "preRoll" } = {}) {
  const core = createEmptyState(["0", "1"]);
  core.phase = "normal";
  core.turn = { ...core.turn, currentPlayerId: currentPlayer, phase: stage };
  core.playerStateById["0"].resources = [...hand];
  const coreTopology = buildTopology([]);
  return {
    core,
    coreTopology,
    me: { ...core.playerStateById["0"], id: "0", name: "HarbourFox", emoji: "🦊", color: "blue" },
    them: { ...core.playerStateById["1"], id: "1", name: "Ben", emoji: "🐻", color: "red", resources: hand },
    bgioProps: {
      G: { core, coreTopology, devCardPlay: null },
      ctx: { phase: "main", currentPlayer, activePlayers: { [currentPlayer]: stage } },
      playerID: "0",
      moves: { buyDevCard: fn(), playDevCardStart: fn(), rollDice: fn(), endTurn: fn() },
    },
  };
}

const meta = {
  title: "Composed Surfaces/Gameplay/Turn Indicators",
  parameters: { layout: "fullscreen" },
};
export default meta;

export const SeatStates = {
  parameters: { viewport: { defaultViewport: "settlehexDesktop" } },
  render: () => {
    const { core, coreTopology, them } = fixture();
    return (
      <div className="flex min-h-screen flex-col items-start gap-ui-12 p-ui-12" style={{ background: SETTLEHEX_TABLE_BACKGROUND }}>
        {[
          ["turn", "Their turn"],
          ["act", "Must act on your turn"],
          ["waiting", "Waiting"],
        ].map(([turnRole, label]) => (
          <div key={turnRole} className="flex items-center gap-ui-8" data-seat-fixture={turnRole}>
            <OpponentPlayerBox
              player={{ ...them, name: `Ben · ${label}` }}
              core={core}
              coreTopology={coreTopology}
              turnRole={turnRole}
            />
          </div>
        ))}
      </div>
    );
  },
  play: async ({ canvasElement }) => {
    for (const role of ["turn", "act", "waiting"]) {
      const seat = canvasElement.querySelector(`[data-seat-fixture="${role}"] [data-turn-role]`);
      expect(seat).toHaveAttribute("data-turn-role", role);
    }
  },
};

function PhoneFixture({ turnRole, turnStatusLines, stage = "preRoll" }) {
  const { me, bgioProps } = fixture({ stage });
  return (
    <div className="min-h-screen" style={{ background: SETTLEHEX_TABLE_BACKGROUND }}>
      <MobilePlayerCockpit
        bgioProps={bgioProps}
        player={me}
        setPlayerAction={fn()}
        setBuildPickup={fn()}
        onTradeClick={fn()}
        onDevCardPurchaseStart={fn()}
        onMobileMetaPanelOpen={fn()}
        themeId="classic"
        canRoll={false}
        canEnd={false}
        statusType="thinking"
        gameStatus={{ title: "Ben is rolling", kind: "waiting_for_roll_other" }}
        diceRoll={[4, 3]}
        turnRole={turnRole}
        turnStatusLines={turnStatusLines}
      />
    </div>
  );
}

export const PhoneTheirTurn = {
  parameters: { viewport: { defaultViewport: "settlehexMobile" } },
  render: () => (
    <PhoneFixture
      turnRole="waiting"
      turnStatusLines={{
        owner: { text: "Ben's turn", isViewer: false, playerId: "1", colourHex: "#d52a2a" },
        step: { text: "Waiting for their roll", tone: "default" },
      }}
    />
  ),
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement);
    expect(await screen.findByText("Ben's turn")).toBeInTheDocument();
    expect(screen.getByText("Waiting for their roll")).toBeInTheDocument();
    expect(canvasElement.querySelector("[data-turn-role]")).toHaveAttribute("data-turn-role", "waiting");
  },
};

export const PhoneDiscardOnTheirTurn = {
  parameters: { viewport: { defaultViewport: "settlehexMobile" } },
  render: () => (
    <PhoneFixture
      turnRole="act"
      stage="robberDiscard"
      turnStatusLines={{
        owner: { text: "Ben's turn", isViewer: false, playerId: "1", colourHex: "#d52a2a" },
        step: { text: "You: discard 3", tone: "act" },
      }}
    />
  ),
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement);
    expect(await screen.findByText("Ben's turn")).toBeInTheDocument();
    expect(canvasElement.querySelector("[data-turn-role]")).toHaveAttribute("data-turn-role", "act");
  },
};
