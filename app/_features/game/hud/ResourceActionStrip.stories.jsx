import React, { useState } from "react";
import { EffectsBoardWrapper } from "bgio-effects/react";
import { buildTopology, createEmptyState } from "@settlehex/game-core";
import { expect, fn, userEvent, waitFor, within } from "@storybook/test";
import { SETTLEHEX_TABLE_BACKGROUND } from "../../theme/backgrounds";
import { Button } from "../../../ui/Button";
import { OpponentPlayerBox } from "./OpponentPlayerBox";
import { PlayerActionContainer } from "./PlayerActionContainer";

const PlayerBar = EffectsBoardWrapper(({ barProps }) => <PlayerActionContainer {...barProps} />);
const hand = ["Wood", "Wood", "Wood", "Brick", "Sheep", "Sheep", "Wheat", "Ore", "Ore"];
const largeHand = [...hand, ...hand];
const confirmed = ["Wood", "Wood", "Ore", "Sheep"];
const applyDiscard = (resources, cards) => {
  const remaining = [...resources];
  for (const card of cards) remaining.splice(remaining.indexOf(card), 1);
  return remaining;
};

const meta = {
  title: "Composed Surfaces/Gameplay/Resource Action Strip",
  parameters: { layout: "fullscreen", viewport: { defaultViewport: "settlehexDesktop" } },
};
export default meta;

function ResourceActionFixture({
  mode = "discard",
  localHand = hand,
  opponentPending = true,
  disconnected = false,
  onSubmit = fn(),
  timeoutControl = false,
  storageKey = null,
}) {
  const [completed, setCompleted] = useState(() => mode === "waiting" ? { id: 1, cards: confirmed } : null);
  const [pickerDone, setPickerDone] = useState(false);
  const [barVersion, setBarVersion] = useState(0);
  const core = createEmptyState(["0", "1"]);
  const coreTopology = buildTopology([]);
  core.phase = "normal";
  core.turn.phase = mode === "before" ? "preRoll" : mode.startsWith("dev") ? "postRoll" : "robberDiscard";
  core.turn.hasRolled = mode !== "before";
  const ownPending = mode === "discard" && !completed;
  const otherPending = opponentPending && core.turn.phase === "robberDiscard";
  core.turn.pendingDiscards = [...(ownPending ? ["0"] : []), ...(otherPending ? ["1"] : [])];
  if (core.turn.phase === "robberDiscard" && core.turn.pendingDiscards.length === 0) core.turn.phase = "robberMove";
  const player = {
    ...core.playerStateById["0"], id: "0", name: "MerryWheatXC", emoji: "🤑", color: "white",
    resources: completed ? applyDiscard(localHand, completed.cards) : localHand,
  };
  const opponent = {
    ...core.playerStateById["1"], id: "1", name: "SettleGraph G23", emoji: "🤖", color: "blue",
    resources: Array(otherPending ? 8 : 4).fill("hidden"),
  };
  core.playerStateById["0"] = player;
  core.playerStateById["1"] = opponent;
  const activePlayers = core.turn.phase === "robberDiscard"
    ? Object.fromEntries(core.turn.pendingDiscards.map((id) => [id, "robberDiscard"]))
    : { "0": mode.startsWith("dev") && !pickerDone ? "devCardChoice" : core.turn.phase };
  const bgioProps = {
    plugins: {},
    G: { core, coreTopology, diceRoll: core.turn.phase.startsWith("robber") ? [3, 4] : [3, 5], devCardPlay: null },
    ctx: { phase: "main", turn: 15, currentPlayer: "0", activePlayers },
    playerID: "0",
    moves: { buyDevCard: fn(), playDevCardStart: fn(), rollDice: fn(), endTurn: fn() },
  };
  const discardStatus = core.turn.phase === "robberDiscard";
  const [timerSnapshot] = useState(() => ({ remainingMs: 24800, receivedAtMs: Date.now() }));
  const resourceAction = ownPending || completed ? {
    key: "discard-test", kind: "discard", count: Math.floor(localHand.length / 2), completed, storageKey,
    waitingFor: otherPending ? opponent.name : null,
    onConfirm: (cards) => {
      onSubmit(cards);
      setCompleted({ id: 1, cards });
    },
  } : mode.startsWith("dev") && !pickerDone ? {
    key: mode, kind: mode, count: mode === "dev-yop" ? 2 : 1,
    onConfirm: (cards) => {
      onSubmit(cards);
      setPickerDone(true);
    },
  } : null;

  return (
    <main className="min-h-screen" tabIndex={-1} style={{ background: SETTLEHEX_TABLE_BACKGROUND }}>
      {timeoutControl && <Button onClick={() => setCompleted({ id: 1, cards: confirmed, forced: true })}>Expire discard timer</Button>}
      {storageKey && <Button onClick={() => setBarVersion((version) => version + 1)}>Reconnect</Button>}
      <div className="pointer-events-none fixed inset-x-0 top-10 flex justify-center">
        <OpponentPlayerBox
          player={opponent} core={core} coreTopology={coreTopology}
          showDiscardPresence discardTimer={otherPending ? timerSnapshot : null}
          presence={disconnected ? { status: "disconnected", remainingMs: 45000 } : null}
        />
      </div>
      <PlayerBar
        key={barVersion}
        {...bgioProps}
        barProps={{
          bgioProps, player, resourceAction, themeId: "classic", isActive: ownPending,
          setPlayerAction: fn(), setBuildPickup: fn(),
          statusType: discardStatus ? "discarding" : "thinking",
          gameStatus: {
            title: core.turn.phase === "preRoll" ? "Roll the dice" : discardStatus ? `${opponent.name} is discarding` : core.turn.phase === "robberMove" ? "Move the robber" : "Your turn",
            kind: ownPending ? "discard_self" : discardStatus ? "discard_other" : "build",
          },
          canRoll: mode === "before", timerSnapshot,
        }}
      />
    </main>
  );
}

const render = (args) => <ResourceActionFixture {...args} />;

export const BeforeTheSeven = { args: { mode: "before" }, render };
export const Empty = { render };
export const PartialHover = {
  render,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Discard wood, 3 available" }));
    await userEvent.click(canvas.getByRole("button", { name: "Discard wood, 2 available" }));
    await userEvent.hover(canvas.getAllByRole("button", { name: "Put back wood" })[1]);
    await expect(canvas.getByRole("button", { name: "Confirm discard" })).toBeDisabled();
  },
};
export const Ready = {
  render,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    canvas.getByRole("main").focus();
    await userEvent.keyboard("1154");
    await expect(canvas.getByRole("button", { name: "Confirm discard" })).toBeEnabled();
  },
};
export const Waiting = { args: { mode: "waiting" }, render };
export const UnderLimit = { args: { mode: "none", localHand: hand.slice(0, 7) }, render };
export const LargeHand = { args: { localHand: largeHand }, render };
export const YearOfPlenty = { args: { mode: "dev-yop" }, render };
export const Monopoly = { args: { mode: "dev-monopoly" }, render };
export const OpponentDiscarding = { args: { mode: "none", localHand: hand.slice(0, 5) }, render };
export const OpponentDisconnected = { args: { ...OpponentDiscarding.args, disconnected: true }, render };
export const OpponentDone = { args: { ...OpponentDiscarding.args, opponentPending: false }, render };
export const KeyboardAndReturn = {
  args: { onSubmit: fn() },
  render,
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement);
    args.onSubmit.mockClear();
    canvas.getByRole("main").focus();
    await userEvent.keyboard("1154{Backspace}3{Enter}");
    await expect(args.onSubmit).toHaveBeenCalledOnce();
    await expect(args.onSubmit).toHaveBeenCalledWith(confirmed);
    await expect(canvas.getByTitle("Waiting for SettleGraph G23")).toBeVisible();
    await expect(canvas.getByRole("status")).toHaveTextContent("Waiting for SettleGraph G23");
    await expect(canvas.getByRole("button", { name: "Cards discarded" })).toBeDisabled();
  },
};
export const DuplicateYearOfPlenty = {
  args: { mode: "dev-yop", onSubmit: fn() },
  render,
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement);
    args.onSubmit.mockClear();
    const wood = canvas.getByRole("button", { name: "Pick wood" });
    await userEvent.dblClick(wood);
    await userEvent.click(canvas.getByRole("button", { name: "Clear one wood pick" }));
    await userEvent.click(wood);
    await userEvent.click(canvas.getByRole("button", { name: "Confirm Year of Plenty" }));
    await expect(args.onSubmit).toHaveBeenCalledWith(["Wood", "Wood"]);
    await waitFor(() => expect(canvas.queryByRole("group", { name: "Year of Plenty" })).not.toBeInTheDocument());
  },
};

export const TimeoutAfterOtherSeat = {
  args: { opponentPending: false, timeoutControl: true, onSubmit: fn() },
  render,
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement);
    args.onSubmit.mockClear();
    await userEvent.click(canvas.getByRole("button", { name: "Discard wood, 3 available" }));
    await userEvent.click(canvas.getByRole("button", { name: "Expire discard timer" }));
    await waitFor(() => expect(canvas.queryByRole("group", { name: "Discard 4 cards" })).not.toBeInTheDocument());
    await expect(canvas.getByRole("button", { name: "Road" })).toBeDisabled();
    await expect(args.onSubmit).not.toHaveBeenCalled();
  },
};

export const ReconnectDraft = {
  args: { storageKey: "settlehex:storybook:discard-draft" },
  render,
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement);
    sessionStorage.removeItem(args.storageKey);
    await userEvent.click(canvas.getByRole("button", { name: "Discard brick, 1 available" }));
    await userEvent.click(canvas.getByRole("button", { name: "Discard wood, 3 available" }));
    await userEvent.click(canvas.getByRole("button", { name: "Reconnect" }));
    await expect(canvas.getAllByRole("button", { name: /Put back/ }).map((button) => button.getAttribute("aria-label")))
      .toEqual(["Put back brick", "Put back wood"]);
    await expect(canvas.getByRole("button", { name: "Discard brick, 0 available" })).toBeDisabled();
    sessionStorage.removeItem(args.storageKey);
  },
};
