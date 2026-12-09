import React from "react";
import { expect, fn, userEvent, waitFor, within } from "@storybook/test";
import "./OpponentPlayerBox.css";
import { TurnControlCluster } from "./TurnControlCluster";
import { MiniDiceFace } from "./MiniDiceFace";
import { Die, useDie } from "./Die";

const meta = {
  title: "Composed Surfaces/Gameplay/Turn Controls",
  args: { onRoll: fn(), onEndTurn: fn() },
  render: args => (
    <div className="flex min-h-screen flex-col items-center justify-center gap-ui-4 p-ui-4">
      <TurnControlCluster
        {...args}
        rollContent={<><MiniDiceFace value={3} aria-hidden="true" /><MiniDiceFace value={5} aria-hidden="true" /></>}
      />
      <output data-testid="control-result">Waiting for control assertions</output>
    </div>
  ),
};
export default meta;

export const Roll = {
  args: { mode: "roll", statusText: "Roll dice" },
  play: async ({ canvasElement, args }) => {
    const screen = within(canvasElement);
    args.onRoll.mockClear();
    args.onEndTurn.mockClear();
    const roll = screen.getByRole("button", { name: "Roll dice" });
    const end = screen.getByRole("button", { name: "End turn unavailable" });
    expect(roll).toBeEnabled();
    expect(end).toBeDisabled();
    await userEvent.click(end);
    expect(args.onEndTurn).not.toHaveBeenCalled();
    await userEvent.click(roll);
    expect(args.onRoll).toHaveBeenCalledOnce();
    roll.focus();
    await userEvent.keyboard("{Enter}");
    expect(args.onRoll).toHaveBeenCalledTimes(2);
    screen.getByTestId("control-result").textContent = "All control assertions passed";
  },
};

export const EndTurn = {
  args: { mode: "endTurn", statusText: "Your turn" },
  play: async ({ canvasElement, args }) => {
    const screen = within(canvasElement);
    args.onRoll.mockClear();
    args.onEndTurn.mockClear();
    const dice = screen.getByRole("button", { name: "Dice result" });
    const end = screen.getByRole("button", { name: "End turn" });
    expect(dice).toBeDisabled();
    expect(end).toBeEnabled();
    await userEvent.click(dice);
    expect(args.onRoll).not.toHaveBeenCalled();
    await userEvent.click(end);
    expect(args.onEndTurn).toHaveBeenCalledOnce();
    end.focus();
    await userEvent.keyboard(" ");
    expect(args.onEndTurn).toHaveBeenCalledTimes(2);
    screen.getByTestId("control-result").textContent = "All control assertions passed";
  },
};

export const Inactive = {
  args: { mode: "inactive", statusText: "Waiting for another player" },
  play: async ({ canvasElement, args }) => {
    const screen = within(canvasElement);
    args.onRoll.mockClear();
    args.onEndTurn.mockClear();
    for (const button of screen.getAllByRole("button")) {
      expect(button).toBeDisabled();
      await userEvent.click(button);
    }
    expect(args.onRoll).not.toHaveBeenCalled();
    expect(args.onEndTurn).not.toHaveBeenCalled();
    screen.getByTestId("control-result").textContent = "All control assertions passed";
  },
};

export const DiceFaces = {
  render: () => (
    <div className="flex min-h-screen flex-wrap items-center justify-center gap-ui-4 p-ui-4">
      {[1, 2, 3, 4, 5, 6].map(value => <MiniDiceFace key={value} value={value} />)}
      <MiniDiceFace value={6} aria-hidden="true" />
      <MiniDiceFace value={0} />
      <output data-testid="control-result">Waiting for control assertions</output>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement);
    expect(screen.getAllByRole("img")).toHaveLength(6);
    for (const value of [1, 2, 3, 4, 5, 6]) {
      expect(screen.getByRole("img", { name: `Die ${value}` }).querySelectorAll("circle")).toHaveLength(value);
    }
    expect(screen.queryByRole("img", { name: "Die 0" })).not.toBeInTheDocument();
    screen.getByTestId("control-result").textContent = "All control assertions passed";
  },
};

function RollingDiceControls() {
  const [firstDieProps, rollFirst] = useDie(1);
  const [secondDieProps, rollSecond] = useDie(2);
  const roll = React.useRef(0);
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-ui-4 p-ui-4">
      <TurnControlCluster
        mode="roll"
        statusText="Roll dice"
        onRoll={() => {
          roll.current += 1;
          const repeatedRoll = roll.current > 1;
          rollFirst({ face: repeatedRoll ? 5 : 6, rollMs: 800, slowdownStartMs: 300 });
          rollSecond({ face: repeatedRoll ? 3 : 4, rollMs: 800, slowdownStartMs: 300, rollVariant: 1 });
        }}
        rollContent={<><Die {...firstDieProps} /><Die {...secondDieProps} /></>}
      />
      <output data-testid="control-result">Waiting for dice assertions</output>
    </div>
  );
}

export const RetainedDiceAcrossRolls = {
  render: () => <RollingDiceControls />,
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement);
    const roll = screen.getByRole("button", { name: "Roll dice" });
    const dice = screen.getAllByRole("img");
    const bodies = dice.map(die => die.querySelector(".jk-die-body"));
    const shadows = dice.map(die => die.querySelector(".jk-shadow"));
    const expectRetainedDice = () => {
      const currentDice = screen.getAllByRole("img");
      for (let index = 0; index < dice.length; index += 1) {
        expect(currentDice[index]).toBe(dice[index]);
        expect(currentDice[index].querySelector(".jk-die-body")).toBe(bodies[index]);
        expect(currentDice[index].querySelector(".jk-shadow")).toBe(shadows[index]);
      }
    };
    const activeAnimations = () => dice.flatMap(die => die.getAnimations({ subtree: true }));
    const expectSettled = async () => {
      await waitFor(() => expect(activeAnimations()).toHaveLength(0), { timeout: 2000 });
      expectRetainedDice();
    };

    await userEvent.click(roll);
    expectRetainedDice();
    expect(dice[0]).toHaveAccessibleName("Die showing 6");
    expect(dice[1]).toHaveAccessibleName("Die showing 4");
    expect(activeAnimations()).toHaveLength(4);
    expect(activeAnimations().every(animation => animation.effect.getTiming().duration === 800)).toBe(true);
    await expectSettled();

    await userEvent.click(roll);
    expectRetainedDice();
    const interruptedAnimations = activeAnimations();
    expect(interruptedAnimations).toHaveLength(4);
    await userEvent.click(roll);
    expectRetainedDice();
    expect(interruptedAnimations.every(animation => animation.playState === "idle")).toBe(true);
    expect(activeAnimations()).toHaveLength(4);
    expect(dice[0]).toHaveAccessibleName("Die showing 5");
    expect(dice[1]).toHaveAccessibleName("Die showing 3");
    await expectSettled();
    screen.getByTestId("control-result").textContent = "All retained dice assertions passed";
  },
};

const ownerLines = {
  mine: { owner: { text: "Your turn", isViewer: true, playerId: "0" }, step: { text: "Roll dice", tone: "act" } },
  theirs: { owner: { text: "Ben's turn", isViewer: false, playerId: "1" }, step: { name: "Ben", text: "to roll", tone: "default" } },
  act: { owner: { text: "Ben's turn", isViewer: false, playerId: "1" }, step: { text: "Discard 5 cards", tone: "act" } },
};

// Each prompt fits the current viewer and action.
export const StatusLines = {
  render: () => (
    <div className="flex min-h-screen flex-col items-center justify-center gap-ui-8 p-ui-4">
      {[
        ["roll", ownerLines.mine, "live"],
        ["inactive", ownerLines.theirs, "stale"],
        ["inactive", ownerLines.act, "fresh"],
      ].map(([mode, lines, tone]) => (
        <div key={lines.step.text} data-lines-fixture={lines.step.text}>
          <TurnControlCluster
            mode={mode}
            statusLines={lines}
            diceTone={tone}
            rollContent={<><MiniDiceFace value={3} aria-hidden="true" /><MiniDiceFace value={5} aria-hidden="true" /></>}
          />
        </div>
      ))}
      <output data-testid="control-result">Waiting for control assertions</output>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement);
    expect(screen.getByText("Roll dice")).toBeInTheDocument();
    expect(screen.getByText("to roll")).toBeInTheDocument();
    expect(screen.getByText("Discard 5 cards").closest("[data-step-tone]")).toHaveAttribute("data-step-tone", "act");
    screen.getByTestId("control-result").textContent = "All control assertions passed";
  },
};

// The returning dice and the roll prompt announce the handover.
function DiceHandoverFixture() {
  const [phase, setPhase] = React.useState("self");
  const mine = phase === "self";
  const lines = phase === "ending"
    ? { ...ownerLines.theirs, step: { name: "Ben", nameSuffix: "'s", text: "turn", tone: "default" } }
    : mine ? ownerLines.mine : ownerLines.theirs;

  // A fast bot can finish its post-roll stage before the next paint.
  React.useEffect(() => {
    if (phase !== "ending") return;
    const frame = requestAnimationFrame(() => setPhase("self"));
    return () => cancelAnimationFrame(frame);
  }, [phase]);
  return (
    <div className="relative min-h-screen p-ui-8">
      <div data-opponent-count="1" className="absolute left-ui-8 top-ui-8 flex items-center gap-ui-4">
        <div className="settlehex-hud-glass flex h-[5rem] w-[18rem] items-center justify-center rounded-panel type-hud-nameplate">Ben</div>
        {mine ? null : <span data-turn-dice-anchor="opponent" className="opponent-player-box__dice-dock" />}
      </div>
      <button type="button" className="absolute left-1/2 top-1/2 -translate-x-1/2" onClick={() => setPhase(mine ? "opponent" : "ending")}>
        Pass the turn
      </button>
      <div className="absolute bottom-ui-8 right-ui-8">
        <TurnControlCluster
          mode={mine ? "roll" : "inactive"}
          statusLines={lines}
          diceSeat={mine ? "self" : "opponent"}
          diceTone={mine ? "live" : "stale"}
          onRoll={fn()}
          rollContent={<><MiniDiceFace value={3} aria-hidden="true" /><MiniDiceFace value={5} aria-hidden="true" /></>}
        />
      </div>
      <output data-testid="control-result">Waiting for control assertions</output>
    </div>
  );
}

export const DiceHandover = {
  parameters: { layout: "fullscreen" },
  render: () => <DiceHandoverFixture />,
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement);
    const travel = () => canvasElement.querySelector(".turn-control-cluster__dice-travel-x");
    await waitFor(() => expect(travel()).toHaveAttribute("data-dice-travel", "rest"));
    await userEvent.click(screen.getByRole("button", { name: "Pass the turn" }));
    await waitFor(() => expect(travel()).toHaveAttribute("data-dice-seat", "opponent"));
    expect(screen.getByRole("button", { name: "Dice result" })).toBeDisabled();
    const prompt = canvasElement.querySelector(".turn-control-strip__status");
    const seen = [];
    const changes = new MutationObserver(() => seen.push(prompt.textContent));
    changes.observe(prompt, { childList: true, characterData: true, subtree: true });
    try {
      await userEvent.click(screen.getByRole("button", { name: "Pass the turn" }));
      await waitFor(() => expect(travel()).toHaveAttribute("data-dice-seat", "self"));
      expect(seen).not.toContain("Ben's turn");
    } finally {
      changes.disconnect();
    }
    expect(screen.getByText("Roll dice")).toBeInTheDocument();
    expect(screen.queryByText("Your turn")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Roll dice" })).toBeEnabled();
    screen.getByTestId("control-result").textContent = "All control assertions passed";
  },
};
