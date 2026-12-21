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

export const RankedLogin = {
  args: {
    ranked: true,
    authOptions: { emailPassword: true, emailOtp: true, socialProviders: ["discord", "google"] },
    onSendCode: fn(async () => {}),
    onVerifyCode: fn(async () => {}),
  },
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement.ownerDocument.body);
    await screen.findByText("Log in to play ranked.");
    expect(screen.getByRole("button", { name: "Continue with email" })).toBeVisible();
    expect(screen.queryByLabelText("Password")).not.toBeInTheDocument();
  },
};

export const SignIn = { name: "Password fallback · Log in", args: { mode: "auth-first" } };

export const EmailOnly = {
  name: "Password fallback · Email only",
  args: { mode: "auth-first", authOptions: { emailPassword: true, socialProviders: [] } },
};

export const RankedGuest = {
  name: "Password fallback · Ranked guest",
  args: { mode: "save-profile", ranked: true },
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement.ownerDocument.body);
    const dialog = within(await screen.findByRole("dialog", { name: "Play ranked 1v1" }));
    expect(dialog.getByRole("button", { name: "Sign up" })).toBeVisible();
    expect(dialog.getByRole("button", { name: "Log in to an existing account" })).toBeVisible();
    expect(dialog.queryByRole("button", { name: "Continue as guest" })).not.toBeInTheDocument();
    await userEvent.click(dialog.getByRole("button", { name: "Not now" }));
    expect(callbacks.onClose).toHaveBeenCalled();
  },
};

export const SaveGuestProfile = { name: "Password fallback · Save guest profile", args: { mode: "save-profile" } };

export const CreateAccount = {
  name: "Password fallback · Create account",
  args: { mode: "auth-first" },
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement.ownerDocument.body);
    await userEvent.click(await screen.findByRole("button", { name: "Create account" }));
    expect(screen.getByLabelText("Password")).toHaveAttribute("autocomplete", "new-password");
  },
};

export const ProviderError = {
  name: "Password fallback · Provider error",
  args: {
    mode: "auth-first",
    onSignInProvider: fn(async () => { throw new Error("Couldn’t log in with Google. Try again."); }),
  },
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement.ownerDocument.body);
    await userEvent.click(await screen.findByRole("button", { name: "Continue with Google" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Couldn’t log in with Google."));
  },
};

export const ProviderPending = {
  name: "Password fallback · Provider pending",
  args: { mode: "auth-first", onSignInProvider: fn(() => new Promise(() => {})) },
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement.ownerDocument.body);
    await userEvent.click(await screen.findByRole("button", { name: "Continue with Discord" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Opening Discord…" })).toBeDisabled());
  },
};

export const GuestSignup = {
  name: "Password fallback · Guest signup",
  args: { mode: "save-profile" },
  play: async ({ canvasElement }) => {
    const dialog = within(await within(canvasElement.ownerDocument.body).findByRole("dialog"));
    expect(dialog.getByRole("button", { name: "Continue with Google" })).toBeVisible();
    expect(dialog.getByRole("button", { name: "Continue with Discord" })).toBeVisible();
    expect(dialog.getByRole("button", { name: "Sign up" })).toBeVisible();
    expect(dialog.getByRole("button", { name: "Log in to an existing account" })).toBeVisible();
    expect(dialog.queryByRole("button", { name: "Continue as guest" })).not.toBeInTheDocument();
    expect(dialog.getByLabelText("Password")).toHaveAttribute("autocomplete", "new-password");
  },
};

export const MissingCredentials = {
  name: "Password fallback · Missing credentials",
  args: { mode: "auth-first" },
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement.ownerDocument.body);
    const signInButtons = await screen.findAllByRole("button", {
      name: "Log in",
    });
    await userEvent.click(signInButtons.at(-1));
    await waitFor(() =>
      expect(screen.getByText("Enter your email and a password.")).toBeVisible()
    );
  },
};

export const EmailSubmitting = {
  name: "Password fallback · Logging in",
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
      name: "Log in",
    });
    await userEvent.click(signInButtons.at(-1));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Logging in…" })).toBeDisabled()
    );
  },
};


function MotionRolloutHarness() {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState('auth-first');
  return <div className="p-ui-6 flex flex-wrap gap-ui-3">
    <Button onClick={() => { setMode('auth-first'); setOpen(true); }}>Open login</Button>
    <Button variant="secondary" onClick={() => { setMode('save-profile'); setOpen(true); }}>Open signup</Button>
    <AccountEntryModal {...meta.args} open={open} mode={mode}
      onClose={() => setOpen(false)}
      onEmailSignIn={async () => { throw new Error('Example sign-in error. Your details are still here so you can try again.'); }}
      onEmailSignUp={async () => { throw new Error('Example account error. Your details are still here so you can try again.'); }} />
  </div>;
}
export const SharedMotionRollout = {
  name: "Password fallback · Dialog transitions",
  render: () => <MotionRolloutHarness />,
  play: async ({canvasElement}) => {
    delete canvasElement.dataset.motionContract;
    const screen = within(canvasElement.ownerDocument.body);
    const trigger = screen.getByRole('button',{name:'Open login'});
    await userEvent.click(trigger);
    await waitFor(() => expect(screen.getByRole('dialog').contains(canvasElement.ownerDocument.activeElement)).toBe(true));
    const email = screen.getByLabelText('Email');
    const password = screen.getByLabelText('Password');
    await userEvent.type(email,'player@example.com');
    await userEvent.type(password,'storybook-password');
    await userEvent.click(screen.getByRole('button',{name:'Create account',pressed:false}));
    expect(screen.getByLabelText('Email')).toBe(email);
    expect(password).toHaveAttribute('autocomplete','new-password');
    await userEvent.click(screen.getByRole('button',{name:'Log in',pressed:false}));
    expect(email).toHaveValue('player@example.com');
    expect(password).toHaveValue('storybook-password');
    await userEvent.click(screen.getAllByRole('button',{name:'Log in'}).at(-1));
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

// A resizing dialog used to hide the fact that its validation text snapped.
// Sample the actual alert, excluding the dialog's own opening animation.
export const PasswordlessFeedback = {
  args: Passwordless.args,
  play: async ({ canvasElement }) => {
    delete canvasElement.dataset.feedbackChecked;
    const screen = within(canvasElement.ownerDocument.body);
    const dialog = await screen.findByRole("dialog");
    const email = within(dialog).getByLabelText("Email");
    const submit = within(dialog).getByRole("button", { name: "Continue with email" });
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const read = () => {
      const alert = dialog.querySelector('[role="alert"]');
      let opacity = alert ? 1 : 0;
      for (let node = alert; node && node !== dialog; node = node.parentElement) {
        opacity *= Number(getComputedStyle(node).opacity);
      }
      return { opacity, height: dialog.offsetHeight, mounted: Boolean(alert) };
    };
    const observe = async (act, shown) => {
      const frames = [read()];
      let frame;
      const sample = () => {
        frames.push(read());
        frame = requestAnimationFrame(sample);
      };
      sample();
      try {
        await act();
        await waitFor(() => expect(read()).toMatchObject({ mounted: shown, opacity: Number(shown) }));
      } finally {
        cancelAnimationFrame(frame);
      }
      const start = frames[0].height;
      const end = read().height;
      expect(shown ? end > start : end < start).toBe(true);
      const fading = frames.filter(({ opacity }) => opacity > 0 && opacity < 1);
      if (reduced) expect(fading).toHaveLength(0);
      else expect(fading.some(({ height }) => height > Math.min(start, end) && height < Math.max(start, end))).toBe(true);
    };
    await observe(() => userEvent.click(submit), true);
    expect(email).toHaveFocus();
    await observe(() => userEvent.type(email, "a"), false);
    expect(email).toHaveFocus();
    canvasElement.dataset.feedbackChecked = "true";
  },
};
