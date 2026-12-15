import React, { useState } from "react";
import { Button } from "../../ui/Button";
import { expect, fn, userEvent, waitFor, within } from "@storybook/test";
import { AccountEntryModal } from "./AccountEntryModal";

const callbacks = {
  onClose: fn(),
  onEmailSignIn: fn(),
  onEmailSignUp: fn(),
  onSignInProvider: fn(),
  onUseExistingAccount: fn(),
};

const meta = {
  title: "Product Patterns/Account & Identity/Account Entry",
  component: AccountEntryModal,
  parameters: { layout: "fullscreen" },
  args: {
    open: true,
    authOptions: {
      emailPassword: true,
      socialProviders: ["google", "discord"],
    },
    ...callbacks,
  },
  argTypes: {
    mode: { control: false },
    authOptions: { control: false },
  },
};

export default meta;

export const SignIn = { args: { mode: "auth-first" } };

export const EmailOnly = {
  args: { mode: "auth-first", authOptions: { emailPassword: true, socialProviders: [] } },
};

export const RankedGuest = {
  args: { mode: "save-profile", ranked: true },
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement.ownerDocument.body);
    const dialog = within(await screen.findByRole("dialog", { name: "Play ranked 1v1" }));
    expect(dialog.getByRole("button", { name: "Sign up" })).toBeVisible();
    expect(dialog.getByRole("button", { name: "Sign in to an existing account" })).toBeVisible();
    expect(dialog.queryByRole("button", { name: "Continue as guest" })).not.toBeInTheDocument();
    await userEvent.click(dialog.getByRole("button", { name: "Not now" }));
    expect(callbacks.onClose).toHaveBeenCalled();
  },
};

export const SaveGuestProfile = { args: { mode: "save-profile" } };

export const CreateAccount = {
  args: { mode: "auth-first" },
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement.ownerDocument.body);
    await userEvent.click(await screen.findByRole("button", { name: "Create account" }));
    expect(screen.getByLabelText("Password")).toHaveAttribute("autocomplete", "new-password");
  },
};

export const ProviderError = {
  args: {
    mode: "auth-first",
    onSignInProvider: fn(async () => { throw new Error("Unable to start sign in. Please try again."); }),
  },
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement.ownerDocument.body);
    await userEvent.click(await screen.findByRole("button", { name: "Continue with Google" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Unable to start sign in."));
  },
};

export const ProviderPending = {
  args: { mode: "auth-first", onSignInProvider: fn(() => new Promise(() => {})) },
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement.ownerDocument.body);
    await userEvent.click(await screen.findByRole("button", { name: "Continue with Discord" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Opening Discord…" })).toBeDisabled());
  },
};

export const GuestSignup = {
  args: { mode: "save-profile" },
  play: async ({ canvasElement }) => {
    const dialog = within(await within(canvasElement.ownerDocument.body).findByRole("dialog"));
    expect(dialog.getByRole("button", { name: "Continue with Google" })).toBeVisible();
    expect(dialog.getByRole("button", { name: "Continue with Discord" })).toBeVisible();
    expect(dialog.getByRole("button", { name: "Sign up" })).toBeVisible();
    expect(dialog.getByRole("button", { name: "Sign in to an existing account" })).toBeVisible();
    expect(dialog.queryByRole("button", { name: "Continue as guest" })).not.toBeInTheDocument();
    expect(dialog.getByLabelText("Password")).toHaveAttribute("autocomplete", "new-password");
  },
};

export const MissingCredentials = {
  args: { mode: "auth-first" },
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement.ownerDocument.body);
    const signInButtons = await screen.findAllByRole("button", {
      name: "Sign in",
    });
    await userEvent.click(signInButtons.at(-1));
    await waitFor(() =>
      expect(screen.getByText("Enter your email and a password.")).toBeVisible()
    );
  },
};

export const EmailSubmitting = {
  args: {
    mode: "auth-first",
    onEmailSignIn: fn(() => new Promise(() => {})),
  },
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement.ownerDocument.body);
    // Let the dialog finish its initial focus before typing into another field.
    await waitFor(() =>
      expect(screen.getByRole("dialog").contains(canvasElement.ownerDocument.activeElement)).toBe(true)
    );
    await userEvent.type(
      await screen.findByLabelText("Email"),
      "player@example.com"
    );
    await userEvent.type(
      await screen.findByLabelText("Password"),
      "storybook-password"
    );
    expect(screen.getByLabelText("Email")).toHaveValue("player@example.com");
    expect(screen.getByLabelText("Password")).toHaveValue("storybook-password");
    const signInButtons = await screen.findAllByRole("button", {
      name: "Sign in",
    });
    await userEvent.click(signInButtons.at(-1));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Signing in…" })).toBeDisabled()
    );
  },
};


function MotionRolloutHarness() {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState('auth-first');
  return <div className="p-ui-6 flex flex-wrap gap-ui-3">
    <Button onClick={() => { setMode('auth-first'); setOpen(true); }}>Open sign in</Button>
    <Button variant="secondary" onClick={() => { setMode('save-profile'); setOpen(true); }}>Open signup</Button>
    <AccountEntryModal {...meta.args} open={open} mode={mode}
      onClose={() => setOpen(false)}
      onEmailSignIn={async () => { throw new Error('Example sign-in error. Your details are still here so you can try again.'); }}
      onEmailSignUp={async () => { throw new Error('Example account error. Your details are still here so you can try again.'); }} />
  </div>;
}
export const SharedMotionRollout = {
  render: () => <MotionRolloutHarness />,
  play: async ({canvasElement}) => {
    delete canvasElement.dataset.motionContract;
    const screen = within(canvasElement.ownerDocument.body);
    const trigger = screen.getByRole('button',{name:'Open sign in'});
    await userEvent.click(trigger);
    await waitFor(() => expect(screen.getByRole('dialog').contains(canvasElement.ownerDocument.activeElement)).toBe(true));
    const email = screen.getByLabelText('Email');
    const password = screen.getByLabelText('Password');
    await userEvent.type(email,'player@example.com');
    await userEvent.type(password,'storybook-password');
    await userEvent.click(screen.getByRole('button',{name:'Create account',pressed:false}));
    expect(screen.getByLabelText('Email')).toBe(email);
    expect(password).toHaveAttribute('autocomplete','new-password');
    await userEvent.click(screen.getByRole('button',{name:'Sign in',pressed:false}));
    expect(email).toHaveValue('player@example.com');
    expect(password).toHaveValue('storybook-password');
    await userEvent.click(screen.getAllByRole('button',{name:'Sign in'}).at(-1));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Example sign-in error'));
    expect(email).toHaveValue('player@example.com');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
    await userEvent.click(screen.getByRole('button',{name:'Open signup'}));
    await screen.findByRole('button',{name:'Sign up'});
    await waitFor(() => expect(screen.getByLabelText('Email')).toBeVisible());
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    canvasElement.dataset.motionContract = 'passed';
  },
};

export const MagicLinkReturn = {
  args: {
    welcome: { player: { currentUsername: "HarbourFox", avatarEmoji: "🦊", avatarColor: "teal" } },
    onClose: fn(),
  },
  play: async ({ canvasElement, args }) => {
    const screen = within(canvasElement.ownerDocument.body);
    const dialog = within(await screen.findByRole("dialog", { name: "Welcome back!" }));
    expect(dialog.getByText("HarbourFox")).toBeVisible();
    expect(dialog.queryByLabelText("Email")).not.toBeInTheDocument();
    await waitFor(() => expect(args.onClose).toHaveBeenCalledTimes(1), { timeout: 3500 });
  },
};

export const Passwordless = {
  args: {
    mode: "save-profile",
    authOptions: { emailOtp: true, socialProviders: ["discord", "google"] },
    onSendCode: fn(async () => {}),
    onVerifyCode: fn(async () => { throw new Error("Try the code from the latest email."); }),
  },
  play: async ({ canvasElement, args }) => {
    const screen = within(canvasElement.ownerDocument.body);
    const dialog = within(await screen.findByRole("dialog", { name: "Log in to SettleHex" }));
    expect(dialog.getByRole("button", { name: "Continue with Google" })).toBeVisible();
    expect(dialog.getByRole("button", { name: "Continue with Discord" })).toBeVisible();
    expect(dialog.queryByLabelText("Password")).not.toBeInTheDocument();
    await userEvent.type(dialog.getByLabelText("Email"), "Player@example.com");
    await userEvent.click(dialog.getByRole("button", { name: "Continue with email" }));
    expect(args.onSendCode).toHaveBeenCalledWith("player@example.com");
    const code = await dialog.findByLabelText("6-digit code");
    await userEvent.type(code, "01234");
    expect(args.onVerifyCode).not.toHaveBeenCalled();
    await userEvent.type(code, "5");
    expect(args.onVerifyCode).toHaveBeenCalledWith({ email: "player@example.com", otp: "012345" });
    expect(await dialog.findByRole("alert")).toHaveTextContent("Try the code from the latest email.");
    await userEvent.click(dialog.getByRole("button", { name: "Change email" }));
    expect(dialog.getByLabelText("Email")).toHaveFocus();
    await userEvent.click(dialog.getByRole("button", { name: "Continue with email" }));
    expect(args.onSendCode).toHaveBeenCalledTimes(1);
    expect(await dialog.findByLabelText("6-digit code")).toHaveValue("");
  },
};
