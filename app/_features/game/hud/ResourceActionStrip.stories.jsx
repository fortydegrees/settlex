import React, { useMemo, useState } from "react";
import { EffectsBoardWrapper } from "bgio-effects/react";
import { buildTopology, createEmptyState } from "@settlehex/game-core";
import { expect, fn, userEvent, waitFor, within } from "@storybook/test";
import { SETTLEHEX_TABLE_BACKGROUND } from "../../theme/backgrounds";
import { Button } from "../../../ui/Button";
import { OpponentPlayerBox } from "./OpponentPlayerBox";
import { PlayerActionContainer } from "./PlayerActionContainer";
import { useTradeDrawerDraft } from "./useTradeDrawer";
import { MobilePlayerCockpit } from "./MobilePlayerCockpit";

const PlayerBar = EffectsBoardWrapper(({ barProps }) => <PlayerActionContainer {...barProps} />);
const PhoneBar = EffectsBoardWrapper(({ barProps }) => <MobilePlayerCockpit {...barProps} />);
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

async function checkDockReturn(canvasElement, close) {
  const slide = canvasElement.querySelector(".resource-action-slide");
  const dock = canvasElement.querySelector(".resource-action-dock");
  await expect(dock).toHaveAttribute("inert");
  await Promise.all(slide.getAnimations({ subtree: true }).map(animation => animation.finished));
  const exit = [];
  const onStart = event => {
    if (event.target === slide && event.propertyName === "transform") exit.push(dock.inert);
  };
  slide.addEventListener("transitionstart", onStart);
  try {
    await close();
    await waitFor(() => expect(dock).not.toHaveAttribute("inert"));
    await expect(slide).not.toBeVisible();
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      await expect(exit).toEqual([true]);
    }
  } finally {
    slide.removeEventListener("transitionstart", onStart);
  }
}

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
export const LastDiscardReturnsDock = {
  args: { opponentPending: false },
  render,
  play: async ({ canvasElement }) => {
    within(canvasElement).getByRole("main").focus();
    await userEvent.keyboard("1154");
    await checkDockReturn(canvasElement, () => userEvent.click(within(canvasElement).getByRole("button", { name: "Confirm discard" })));
  },
};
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
    await waitFor(() => expect(canvas.getByRole("button", { name: "Road" })).toBeVisible());
    await expect(canvas.queryByRole("group", { name: "Discard 4 cards" })).not.toBeInTheDocument();
    await expect(canvas.getByText("SettleGraph G23 is discarding")).toBeVisible();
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
    await userEvent.click(canvas.getByRole("button", { name: "Remove one wood, 2 selected" }));
    expect(canvas.getByRole("button", { name: "Remove one wood, 1 selected" })).toBeEnabled();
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

const tradeHand = ["Wood", "Wood", "Wood", "Wood", "Sheep", "Sheep"];
const countCards = (cards) => cards.reduce((counts, card) => ({ ...counts, [card]: (counts[card] ?? 0) + 1 }), {});

function TradeFixture({
  localHand = tradeHand,
  preset = null,
  bankWithout = null,
  phone = false,
  respond = true,
  onConfirm = fn(),
}) {
  const [tradeAction, setTradeAction] = useState(() => ({
    key: "trade-test", preset, openedAfterLogId: 0, blocked: false,
  }));
  // One server update carries the new hand, the log row and the next revision together.
  const [server, setServer] = useState(() => ({ hand: localHand, gameLog: [], revision: 1 }));
  const { gameLog } = server;
  const { core, coreTopology, player } = useMemo(() => {
    const core = createEmptyState(["0", "1"]);
    const coreTopology = buildTopology([]);
    core.phase = "normal";
    core.turn.phase = "postRoll";
    core.turn.hasRolled = true;
    // A sheep port the local player has settled, so sheep trades at 2:1.
    coreTopology.portsByNodeId = { 5: "Sheep" };
    core.buildingsByNodeId[5] = { ownerId: "0", type: "settlement" };
    if (bankWithout) core.bank.resources = core.bank.resources.filter((resource) => resource !== bankWithout);
    const player = {
      ...core.playerStateById["0"], id: "0", name: "MerryWheatXC", emoji: "🤑", color: "white",
      resources: server.hand,
    };
    core.playerStateById["0"] = player;
    return { core, coreTopology, player };
  }, [server.hand, bankWithout]);
  const bgioProps = {
    plugins: {},
    G: { core, coreTopology, diceRoll: [3, 5], devCardPlay: null, gameLog, gameLogSeq: gameLog.length },
    ctx: { phase: "main", turn: 15, currentPlayer: "0", activePlayers: { "0": "postRoll" } },
    playerID: "0",
    moves: { buyDevCard: fn(), playDevCardStart: fn(), rollDice: fn(), endTurn: fn() },
  };
  const [timerSnapshot] = useState(() => ({ remainingMs: 24800, receivedAtMs: Date.now() }));
  const draftState = useTradeDrawerDraft();
  const action = tradeAction && {
    ...tradeAction,
    draftState,
    revision: server.revision,
    onConfirm: (payload, slots) => {
      onConfirm(payload, slots);
      if (!respond) return;
      setServer(({ hand: before, gameLog: rows, revision }) => ({
        hand: [...applyDiscard(before, payload.give), ...payload.receive],
        gameLog: [...rows, {
          id: rows.length + 1, type: "trade:maritime", actorId: "0",
          data: { give: countCards(payload.give), receive: countCards(payload.receive) },
        }],
        revision: revision + 1,
      }));
      setTimeout(() => setTradeAction(null), 1200);
    },
    onClose: () => setTradeAction(null),
  };
  const Bar = phone ? PhoneBar : PlayerBar;
  return (
    <main className="min-h-screen" tabIndex={-1} style={{ background: SETTLEHEX_TABLE_BACKGROUND }}>
      {!respond && (
        <Button onClick={() => setServer((state) => ({ ...state, revision: state.revision + 1 }))}>
          Reject trade
        </Button>
      )}
      <Bar
        {...bgioProps}
        barProps={{
          bgioProps, player, tradeAction: action, themeId: "classic", isActive: true,
          setPlayerAction: fn(), setBuildPickup: fn(),
          statusType: "thinking", gameStatus: { title: "Your turn", kind: "build" },
          canRoll: false, canEnd: true, timerSnapshot,
        }}
      />
    </main>
  );
}

const renderTrade = (args) => <TradeFixture {...args} />;
const getTradeCanvas = (canvasElement) => within(canvasElement);
const give = (canvas, resource, rate) => userEvent.click(canvas.getByRole("button", { name: `Give ${rate} ${resource}` }));
const getBank = (canvas, resource) => canvas.getByRole("button", { name: `Get ${resource}` });
const confirmButton = (canvas) => canvas.getByRole("button", { name: "Confirm trade" });

export const TradeOpen = {
  render: renderTrade,
  play: async ({ canvasElement }) => {
    const canvas = getTradeCanvas(canvasElement);
    await waitFor(() => expect(canvas.getByRole("button", { name: "Give 4 wood" })).toBeEnabled());
    await waitFor(() => expect(canvas.getByRole("button", { name: "Give 2 sheep" })).toBeEnabled());
    await waitFor(() => expect(canvas.getByRole("button", { name: "Give 4 ore" })).toBeDisabled());
  },
};

export const TradeFromHandCard = {
  args: { preset: "Wood" },
  render: renderTrade,
  play: async ({ canvasElement }) => {
    const canvas = getTradeCanvas(canvasElement);
    const stack = canvas.getByRole("button", { name: "Take back 4 wood" });
    await waitFor(() => expect(stack.querySelectorAll("img")).toHaveLength(4));
    await waitFor(() => expect(getBank(canvas, "wood")).toBeDisabled());
  },
};

export const CloseTradeReturnsDock = {
  render: renderTrade,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    canvas.getByRole("main").focus();
    await checkDockReturn(canvasElement, () => userEvent.keyboard("{Escape}"));
    await expect(canvas.getByRole("button", { name: "Trade", exact: true })).toBeEnabled();
  },
};

export const TradeReady = {
  render: renderTrade,
  play: async ({ canvasElement }) => {
    const canvas = getTradeCanvas(canvasElement);
    await give(canvas, "wood", 4);
    await userEvent.click(getBank(canvas, "ore"));
    await waitFor(() => expect(confirmButton(canvas)).toBeEnabled());
    await waitFor(() => expect(getBank(canvas, "ore")).toHaveAttribute("aria-pressed", "true"));
    expect(canvas.getByRole("button", { name: "Remove one ore, 1 selected" })).toBeEnabled();
    // The other bank cards dim but stay live, since a tap replaces the pick.
    await waitFor(() => expect(getBank(canvas, "brick")).toHaveAttribute("data-spare"));
    await waitFor(() => expect(getBank(canvas, "brick")).toBeEnabled());
  },
};

export const TradeTwice = {
  args: { localHand: Array(8).fill("Wood") },
  render: renderTrade,
  play: async ({ canvasElement }) => {
    const canvas = getTradeCanvas(canvasElement);
    await give(canvas, "wood", 4);
    await give(canvas, "wood", 4);
    await userEvent.click(getBank(canvas, "brick"));
    await userEvent.click(getBank(canvas, "ore"));
    await waitFor(() => expect(confirmButton(canvas)).toBeEnabled());
  },
};

export const TradeForTwoOfAKind = {
  args: { localHand: Array(8).fill("Wood"), onConfirm: fn() },
  render: renderTrade,
  play: async ({ args, canvasElement }) => {
    const canvas = getTradeCanvas(canvasElement);
    args.onConfirm.mockClear();
    await give(canvas, "wood", 4);
    await give(canvas, "wood", 4);
    await userEvent.click(getBank(canvas, "ore"));
    expect(canvas.getByRole("button", { name: "Give 4 wood" })).toBeDisabled();
    expect(canvas.getByRole("button", { name: "Give 4 ore" })).toBeDisabled();
    await userEvent.click(getBank(canvas, "ore"));
    const remove = canvas.getByRole("button", { name: "Remove one ore, 2 selected" });
    remove.focus();
    await userEvent.keyboard("{Enter}");
    expect(args.onConfirm).not.toHaveBeenCalled();
    expect(confirmButton(canvas)).toBeDisabled();
    expect(canvas.getByRole("button", { name: "Remove one ore, 1 selected" })).toBeEnabled();
    await userEvent.click(getBank(canvas, "ore"));
    await userEvent.click(confirmButton(canvas));
    await waitFor(() => expect(args.onConfirm).toHaveBeenCalledOnce());
    expect(args.onConfirm.mock.calls[0][0]).toEqual({ give: Array(8).fill("Wood"), receive: ["Ore", "Ore"] });
  },
};

export const TradeTwoKinds = {
  render: renderTrade,
  play: async ({ canvasElement }) => {
    const canvas = getTradeCanvas(canvasElement);
    await give(canvas, "wood", 4);
    await give(canvas, "sheep", 2);
    await userEvent.click(getBank(canvas, "brick"));
    await userEvent.click(getBank(canvas, "ore"));
    await waitFor(() => expect(confirmButton(canvas)).toBeEnabled());
    await waitFor(() => expect(canvas.getByRole("button", { name: "Take back 4 wood" })).toBeVisible());
    await waitFor(() => expect(canvas.getByRole("button", { name: "Take back 2 sheep" })).toBeVisible());
  },
};

export const TradeTakeBack = {
  render: renderTrade,
  play: async ({ canvasElement }) => {
    const canvas = getTradeCanvas(canvasElement);
    await give(canvas, "sheep", 2);
    await waitFor(() => expect(getBank(canvas, "ore")).toBeEnabled());
    await userEvent.click(canvas.getByRole("button", { name: "Take back 2 sheep" }));
    await waitFor(() => expect(canvas.queryByRole("button", { name: /take back/i })).not.toBeInTheDocument());
    await waitFor(() => expect(getBank(canvas, "ore")).toBeDisabled());
  },
};

export const TradeEmptyBank = {
  args: { bankWithout: "Ore" },
  render: renderTrade,
  play: async ({ canvasElement }) => {
    const canvas = getTradeCanvas(canvasElement);
    await give(canvas, "wood", 4);
    await waitFor(() => expect(canvas.getByRole("button", { name: "Ore, none left in the bank" })).toBeDisabled());
    await waitFor(() => expect(getBank(canvas, "brick")).toBeEnabled());
  },
};

export const TradeDone = {
  args: { onConfirm: fn() },
  render: renderTrade,
  play: async ({ args, canvasElement }) => {
    const canvas = getTradeCanvas(canvasElement);
    args.onConfirm.mockClear();
    await give(canvas, "wood", 4);
    await userEvent.click(getBank(canvas, "ore"));
    await userEvent.click(confirmButton(canvas));
    await waitFor(() => expect(args.onConfirm).toHaveBeenCalledOnce());
    await expect(args.onConfirm.mock.calls[0][0]).toEqual({
      give: ["Wood", "Wood", "Wood", "Wood"], receive: ["Ore"],
    });
    await waitFor(() => expect(canvas.getByRole("status")).toHaveTextContent("Traded"));
    // The hand no longer holds the wood, but the closing drawer still shows the trade that was sent.
    await waitFor(() => {
      const drawer = canvasElement.querySelector('[role="group"][aria-label="Trade with the bank"]');
      expect(drawer.querySelectorAll('img[data-trade-side="give"]')).toHaveLength(4);
      expect(drawer.querySelectorAll('img[data-trade-side="receive"][data-trade-resource="Ore"]')).toHaveLength(1);
    });
    // The closed drawer is hidden, not unmounted.
    await waitFor(
      () => expect(canvas.queryByRole("group", { name: "Trade with the bank" })).not.toBeInTheDocument(),
      { timeout: 4000 },
    );
  },
};

export const TradeEnterAfterMouse = {
  args: { onConfirm: fn() },
  render: renderTrade,
  play: async ({ args, canvasElement }) => {
    const canvas = getTradeCanvas(canvasElement);
    args.onConfirm.mockClear();
    await give(canvas, "wood", 4);
    await userEvent.click(getBank(canvas, "ore"));
    await waitFor(() => expect(confirmButton(canvas)).toBeEnabled());
    // Focus is still on the ore just clicked: Enter confirms rather than unpicking it.
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(args.onConfirm).toHaveBeenCalledOnce());
    await waitFor(() => expect(args.onConfirm.mock.calls[0][0]).toEqual({
      give: ["Wood", "Wood", "Wood", "Wood"], receive: ["Ore"],
    }));
    await waitFor(() => expect(canvas.getByRole("status")).toHaveTextContent("Traded"));
  },
};

const pause = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

export const TradePending = {
  args: { respond: false, onConfirm: fn() },
  render: renderTrade,
  play: async ({ args, canvasElement }) => {
    const canvas = getTradeCanvas(canvasElement);
    args.onConfirm.mockClear();
    await give(canvas, "wood", 4);
    await userEvent.click(getBank(canvas, "ore"));
    await userEvent.click(confirmButton(canvas));
    await waitFor(() => expect(args.onConfirm).toHaveBeenCalledOnce());
    // No result yet: the square stays off well past a second, and Enter does nothing.
    await pause(1500);
    await waitFor(() => expect(confirmButton(canvas)).toBeDisabled());
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(args.onConfirm).toHaveBeenCalledOnce());
    // A new revision without a result means the move was refused: try again.
    await userEvent.click(canvas.getByRole("button", { name: "Reject trade" }));
    await waitFor(() => expect(confirmButton(canvas)).toBeEnabled());
    await userEvent.click(confirmButton(canvas));
    await waitFor(() => expect(args.onConfirm).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(confirmButton(canvas)).toBeDisabled());
    // A lost update frees the trade after the fallback.
    await waitFor(() => expect(confirmButton(canvas)).toBeEnabled(), { timeout: 6000 });
  },
};

export const TradePhone = {
  args: { phone: true },
  parameters: { viewport: { defaultViewport: "settlehexMobile" } },
  render: renderTrade,
  play: TradeReady.play,
};
