import { expect, fn, userEvent, waitFor, within } from "@storybook/test";
import { Button } from "../../../ui/Button";
import { UnavailableMatchPage } from "../../../g/[matchID]/UnavailableMatchPage";
import { HomeErrorBanner } from "../../home/HomeErrorBanner";
import { InterruptedDuelRecovery } from "../room/InterruptedDuelRecovery";
import {
  getReconnectStatusBannerProps,
} from "./GlobalReconnectBanner";
import { GlassPillButton } from "../../../ui/GlassPillButton";
import { IdlePromptModal } from "../../game/dialogs/IdlePromptModal";
import { ResignConfirmDialog } from "../../game/dialogs/ResignConfirmDialog";
import { StatusBanner } from "../../../ui/StatusBanner";

const meta = {
  title: "Composed Surfaces/Alerts & Recovery/Recovery Surfaces",
  parameters: { layout: "fullscreen" },
};

export default meta;

const bannerStage = (children) => (
  <div className="mx-auto flex min-h-screen w-full max-w-3xl items-start px-4 py-8 sm:py-12">
    <div className="w-full">{children}</div>
  </div>
);

export const StatusBannerNeutral = {
  render: () =>
    bannerStage(
      <StatusBanner
        {...getReconnectStatusBannerProps({ playerName: null })}
      />
    ),
};

export const StatusBannerDanger = {
  render: () =>
    bannerStage(
      <StatusBanner
        variant="danger"
        title="Connection lost. Trying to reconnect…"
        className="max-w-lg"
      />
    ),
};

export const LobbyErrorDismiss = {
  args: {
    onDismiss: fn(),
  },
  render: ({ onDismiss }) => (
    <HomeErrorBanner error="Invalid origin" onDismiss={onDismiss} />
  ),
  play: async ({ canvasElement, args }) => {
    const screen = within(canvasElement.ownerDocument.body);
    args.onDismiss.mockClear();
    await userEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(args.onDismiss).toHaveBeenCalledOnce();
  },
};

export const ReconnectStatusRecipe = {
  args: {
    onRejoin: fn(),
    onDismiss: fn(),
  },
  render: ({ onRejoin, onDismiss }) => {
    const statusBannerProps = getReconnectStatusBannerProps({
      matchID: "storybook-reconnect",
      playerID: "0",
      playerName: "HarbourFox",
      href: "/g/storybook-reconnect",
    });

    return bannerStage(
      <StatusBanner
        {...statusBannerProps}
        actions={
          <>
            <GlassPillButton
              className="w-full justify-center sm:w-auto sm:min-w-[11rem]"
              onClick={onRejoin}
            >
              Rejoin match
            </GlassPillButton>
            <Button
              variant="ghost"
              className="w-full justify-center sm:w-auto"
              onClick={onDismiss}
            >
              Dismiss
            </Button>
          </>
        }
      />
    );
  },
  play: async ({ canvasElement, args }) => {
    const screen = within(canvasElement.ownerDocument.body);
    args.onDismiss.mockClear();
    args.onRejoin.mockClear();
    const dismiss = await screen.findByRole("button", { name: "Dismiss" });
    await userEvent.click(dismiss);
    expect(args.onDismiss).toHaveBeenCalledOnce();
    expect(args.onRejoin).not.toHaveBeenCalled();
  },
};

export const IdlePrompt = {
  args: {
    remainingMs: 42_000,
    onAcknowledge: fn(),
  },
  render: (args) => <IdlePromptModal {...args} />,
  play: async ({ canvasElement, args }) => {
    const screen = within(canvasElement.ownerDocument.body);
    args.onAcknowledge.mockClear();
    await waitFor(() =>
      expect(
        screen.getByRole("dialog", { name: "Are you still there?" })
      ).toBeVisible()
    );
    await userEvent.click(
      screen.getByRole("button", { name: "I’m still here" })
    );
    expect(args.onAcknowledge).toHaveBeenCalledOnce();
  },
};

export const ResignConfirmation = {
  args: {
    open: true,
    onOpenChange: fn(),
    onConfirm: fn(),
  },
  render: (args) => <ResignConfirmDialog {...args} />,
  play: async ({ canvasElement, args }) => {
    const screen = within(canvasElement.ownerDocument.body);
    args.onOpenChange.mockClear();
    args.onConfirm.mockClear();
    await waitFor(() =>
      expect(
        screen.getByRole("alertdialog", { name: "Resign this match?" })
      ).toBeVisible()
    );
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(args.onOpenChange).toHaveBeenCalledWith(false);
    expect(args.onConfirm).not.toHaveBeenCalled();
  },
};

export const IdleSubmitting = {
  ...IdlePrompt,
  args: { ...IdlePrompt.args, isSubmitting: true },
  play: async ({ canvasElement }) => {
    expect(await within(canvasElement.ownerDocument.body).findByRole("button", { name: "Sending…" })).toBeDisabled();
  },
};

export const IdleError = {
  ...IdlePrompt,
  args: { ...IdlePrompt.args, error: "Could not confirm you are here. Check your connection and try again." },
};

export const UnavailableMatch = {
  render: () => <UnavailableMatchPage matchID="storybook-unavailable" />,
};

export const UnavailableLongMatchId = {
  render: () => <UnavailableMatchPage matchID="storybook-unavailable-very-long-match-identifier-for-wrapping" />,
};

export const InterruptedDuel = {
  args: {
    onReturnToLobby: fn(),
    onLookAgain: fn(),
  },
  render: (args) => (
    <InterruptedDuelRecovery
      error=""
      {...args}
    />
  ),
  play: async ({ canvasElement, args }) => {
    const screen = within(canvasElement);
    args.onReturnToLobby.mockClear();
    args.onLookAgain.mockClear();
    await userEvent.click(
      screen.getByRole("button", { name: "Return to lobby" })
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Look again" })
    );
    expect(args.onReturnToLobby).toHaveBeenCalledOnce();
    expect(args.onLookAgain).toHaveBeenCalledOnce();
  },
};

export const InterruptedDuelRecoveryPending = {
  args: {
    onReturnToLobby: fn(),
    onLookAgain: fn(),
  },
  render: (args) => (
    <InterruptedDuelRecovery pendingAction="search" error="" {...args} />
  ),
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement);
    expect(
      screen.getByRole("button", { name: "Return to lobby" })
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Checking duel…" })
    ).toBeDisabled();
  },
};

export const InterruptedDuelReturningToLobby = {
  ...InterruptedDuelRecoveryPending,
  render: (args) => <InterruptedDuelRecovery pendingAction="lobby" error="" {...args} />,
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement);
    expect(screen.getByRole("button", { name: "Returning…" })).toHaveAttribute("aria-busy", "true");
    const search = screen.getByRole("button", { name: "Look again" });
    expect(search).toBeDisabled();
    expect(search).not.toHaveAttribute("aria-busy");
  },
};

export const InterruptedDuelRecoveryError = {
  args: {
    onReturnToLobby: fn(),
    onLookAgain: fn(),
  },
  render: (args) => (
    <InterruptedDuelRecovery
      error="The duel could not be released. Try again."
      {...args}
    />
  ),
};
